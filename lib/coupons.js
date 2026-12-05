import "server-only";
import { cookies } from "next/headers";
import { normalizePakPhone, pickBestAutoCoupon } from "./store";
import {
  buildAntiAbuseFingerprints,
  createDeviceId,
  signDeviceId,
  verifyDeviceCookie,
} from "./coupon-guard-core";

export const DEVICE_COOKIE = "mc_did";
const DEVICE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year
const IP_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days (prevents rapid incognito farming without hurting CGNAT weeks later)

function getGuardSecret() {
  return process.env.AUTH_SECRET || "dev-only-secret-change-me";
}

/** Reads and verifies the tamper-proof HttpOnly device cookie (safe in Server Components & API routes). */
export async function getDeviceIdFromCookies() {
  try {
    const store = await cookies();
    const raw = store.get(DEVICE_COOKIE)?.value;
    return verifyDeviceCookie(raw, getGuardSecret());
  } catch {
    return "";
  }
}

/** Attaches a signed 1-year HttpOnly device cookie onto an API NextResponse for the given deviceId. */
export function setDeviceCookie(response, deviceId) {
  const id = deviceId || createDeviceId();
  if (response?.cookies?.set) {
    response.cookies.set(DEVICE_COOKIE, signDeviceId(id, getGuardSecret()), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: DEVICE_COOKIE_MAX_AGE,
    });
  }
  return id;
}

/** Builds phone match variants so 0300..., 92300..., +92300... all match prior orders. */
export function phoneMatchCandidates(phone) {
  const raw = String(phone || "").trim();
  if (!raw) return [];
  const norm = normalizePakPhone(raw);
  const out = new Set([raw]);
  if (norm && /^923\d{9}$/.test(norm)) {
    out.add(norm);
    out.add(`+${norm}`);
    out.add(`0${norm.slice(2)}`);
  }
  return [...out];
}

/**
 * Checks whether a customer has any prior non-cancelled order by userId, email, or phone.
 * Covers historical orders placed before CouponRedemption tracking as well as non-coupon orders.
 */
export async function hasPreviousOrders(db, { userId = null, email = "", phone = "" } = {}) {
  const or = [];
  if (userId) or.push({ userId: Number(userId) });
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (cleanEmail && /^\S+@\S+\.\S+$/.test(cleanEmail)) {
    or.push({ email: { equals: cleanEmail, mode: "insensitive" } });
  }
  const phones = phoneMatchCandidates(phone);
  if (phones.length > 0) {
    or.push({ phone: { in: phones } });
  }
  if (or.length === 0) return false;

  const prior = await db.order.findFirst({
    where: { status: { not: "CANCELLED" }, OR: or },
    select: { id: true },
  });
  return Boolean(prior);
}

/**
 * Multi-layer server-side anti-abuse check for first-order coupons (like WELCOME10).
 * Blocks reuse across different accounts/emails by cross-checking:
 *   1. Account userId
 *   2. Canonical email (strips Gmail dots + all +aliases)
 *   3. Normalized Pakistani phone number (03xx / +923xx / 923xx)
 *   4. Normalized physical delivery address + city + province
 *   5. Signed HttpOnly persistent browser/device cookie (mc_did)
 *   6. PCI-safe card fingerprint (brand + last4 + expiry)
 *   7. 7-day IP cooldown (stops incognito-window coupon farming)
 */
export async function checkFirstOrderEligibility(
  db,
  { userId = null, email = "", phone = "", address = "", city = "", province = "", deviceId = "", cardMeta = null, ip = "" } = {}
) {
  const fingerprints = buildAntiAbuseFingerprints(
    { email, phone, address, city, province, deviceId, cardMeta, ip },
    getGuardSecret()
  );

  // Layer 1: Historical / non-coupon prior order match by userId, email, or phone
  const priorOrder = await hasPreviousOrders(db, { userId, email, phone });
  if (priorOrder) {
    return { eligible: false, matchedSignal: "prior_order", fingerprints };
  }

  // Layer 2: Multi-signal CouponRedemption anti-abuse ledger (ignores cancelled orders)
  const ipWindowStart = new Date(Date.now() - IP_COOLDOWN_MS);
  const ledgerOr = [];
  if (userId) ledgerOr.push({ userId: Number(userId) });
  if (fingerprints.emailHash) ledgerOr.push({ emailHash: fingerprints.emailHash });
  if (fingerprints.phoneHash) ledgerOr.push({ phoneHash: fingerprints.phoneHash });
  if (fingerprints.addressHash) ledgerOr.push({ addressHash: fingerprints.addressHash });
  if (fingerprints.deviceHash) ledgerOr.push({ deviceHash: fingerprints.deviceHash });
  if (fingerprints.cardHash) ledgerOr.push({ cardHash: fingerprints.cardHash });
  if (fingerprints.ipHash) {
    ledgerOr.push({ ipHash: fingerprints.ipHash, createdAt: { gte: ipWindowStart } });
  }

  if (ledgerOr.length > 0 && db.couponRedemption) {
    try {
      const priorRedemption = await db.couponRedemption.findFirst({
        where: {
          order: { status: { not: "CANCELLED" } },
          coupon: { firstOrderOnly: true },
          OR: ledgerOr,
        },
        select: {
          id: true,
          userId: true,
          emailHash: true,
          phoneHash: true,
          addressHash: true,
          deviceHash: true,
          cardHash: true,
          ipHash: true,
        },
      });
      if (priorRedemption) {
        let matchedSignal = "ledger";
        if (userId && priorRedemption.userId === Number(userId)) matchedSignal = "account";
        else if (fingerprints.emailHash && priorRedemption.emailHash === fingerprints.emailHash) matchedSignal = "email";
        else if (fingerprints.phoneHash && priorRedemption.phoneHash === fingerprints.phoneHash) matchedSignal = "phone";
        else if (fingerprints.addressHash && priorRedemption.addressHash === fingerprints.addressHash) matchedSignal = "address";
        else if (fingerprints.cardHash && priorRedemption.cardHash === fingerprints.cardHash) matchedSignal = "card";
        else if (fingerprints.deviceHash && priorRedemption.deviceHash === fingerprints.deviceHash) matchedSignal = "device";
        else if (fingerprints.ipHash && priorRedemption.ipHash === fingerprints.ipHash) matchedSignal = "ip";
        return { eligible: false, matchedSignal, fingerprints };
      }
    } catch {
      // Graceful fallback if migration hasn't been applied in a dev environment yet
    }
  }

  return { eligible: true, matchedSignal: null, fingerprints };
}

/** Records hashed multi-signal fingerprints atomically inside the order transaction. */
export async function recordCouponRedemption(tx, { couponId, orderId, userId = null, fingerprints }) {
  if (!tx.couponRedemption || !couponId || !orderId) return;
  await tx.couponRedemption.create({
    data: {
      couponId,
      orderId,
      userId: userId ?? null,
      emailHash: fingerprints.emailHash || "",
      phoneHash: fingerprints.phoneHash || "",
      addressHash: fingerprints.addressHash || "",
      deviceHash: fingerprints.deviceHash || null,
      cardHash: fingerprints.cardHash || null,
      ipHash: fingerprints.ipHash || null,
    },
  });
}

/** Returns public metadata for all active auto-apply coupons. */
export async function getActiveAutoCoupons(db) {
  const rows = await db.coupon.findMany({
    where: { active: true, autoApply: true },
    orderBy: [{ firstOrderOnly: "desc" }, { createdAt: "asc" }],
    select: {
      code: true,
      type: true,
      value: true,
      minOrder: true,
      maxUses: true,
      usedCount: true,
      active: true,
      autoApply: true,
      firstOrderOnly: true,
      expiresAt: true,
    },
  });
  return rows.map((c) => ({
    ...c,
    expiresAt: c.expiresAt ? c.expiresAt.toISOString() : null,
  }));
}

/** Server-side resolver returning multi-signal first-order eligibility and best auto-applied offer. */
export async function resolveAutoCouponForCustomer(
  db,
  { user = null, email = "", phone = "", address = "", city = "", province = "", deviceId = "", ip = "", subtotal = 0, settings }
) {
  const [elig, autoCoupons] = await Promise.all([
    checkFirstOrderEligibility(db, {
      userId: user?.id ?? null,
      email: email || user?.email || "",
      phone: phone || user?.phone || "",
      address: address || user?.address || "",
      city: city || user?.city || "",
      province: province || user?.province || "",
      deviceId,
      ip,
    }),
    getActiveAutoCoupons(db),
  ]);

  const isFirstOrder = elig.eligible;
  const { best, nextUnlock } = pickBestAutoCoupon(autoCoupons, {
    subtotal,
    isFirstOrder,
    shippingFee: settings.shippingFee,
    freeShippingThreshold: settings.freeShippingThreshold,
  });
  return { isFirstOrder, matchedSignal: elig.matchedSignal, best, nextUnlock, autoCoupons };
}

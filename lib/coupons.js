import "server-only";
import { normalizePakPhone, pickBestAutoCoupon } from "./store";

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
 * Used server-side to strictly enforce firstOrderOnly coupons like WELCOME10.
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

/** Server-side resolver returning first-order eligibility and best auto-applied offer. */
export async function resolveAutoCouponForCustomer(db, { user = null, email = "", phone = "", subtotal = 0, settings }) {
  const [hasPrior, autoCoupons] = await Promise.all([
    hasPreviousOrders(db, {
      userId: user?.id ?? null,
      email: email || user?.email || "",
      phone: phone || user?.phone || "",
    }),
    getActiveAutoCoupons(db),
  ]);
  const isFirstOrder = !hasPrior;
  const { best, nextUnlock } = pickBestAutoCoupon(autoCoupons, {
    subtotal,
    isFirstOrder,
    shippingFee: settings.shippingFee,
    freeShippingThreshold: settings.freeShippingThreshold,
  });
  return { isFirstOrder, best, nextUnlock, autoCoupons };
}

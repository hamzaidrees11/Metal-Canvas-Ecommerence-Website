import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import { checkFirstOrderEligibility, getDeviceIdFromCookies, setDeviceCookie } from "@/lib/coupons";
import { createDeviceId } from "@/lib/coupon-guard-core";
import { getClientIp } from "@/lib/rate-limit";
import { ok, fail, readJson } from "@/lib/api";
import { computeCouponBenefit, formatPKR } from "@/lib/store";

export async function POST(request) {
  const ip = getClientIp(request);
  const { code, subtotal, email, phone, address, city, province } = await readJson(request);
  const clean = String(code || "").trim().toUpperCase();
  const sub = Math.max(0, parseInt(subtotal, 10) || 0);
  if (!clean) return fail("Please enter a promo code.");

  const [coupon, user, settings, existingDeviceId] = await Promise.all([
    prisma.coupon.findUnique({ where: { code: clean } }),
    getCurrentUser(),
    getStoreSettings(),
    getDeviceIdFromCookies(),
  ]);
  const deviceId = existingDeviceId || createDeviceId();

  if (!coupon || !coupon.active) return fail("Invalid or inactive promo code.", 404);
  if (coupon.expiresAt && coupon.expiresAt < new Date()) return fail("This promo code has expired.", 400);
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) return fail("This promo code has reached its usage limit.", 400);
  if (sub < coupon.minOrder) {
    return fail(`Minimum order of ${formatPKR(coupon.minOrder)} required for code ${coupon.code}.`, 400);
  }
  if (coupon.firstOrderOnly) {
    const elig = await checkFirstOrderEligibility(prisma, {
      userId: user?.id ?? null,
      email: email || user?.email || "",
      phone: phone || user?.phone || "",
      address: address || user?.address || "",
      city: city || user?.city || "",
      province: province || user?.province || "",
      deviceId,
      ip,
    });
    if (!elig.eligible) {
      return fail(
        `Promo code ${coupon.code} is limited to one first-time order per customer, device, phone, card, or delivery address.`,
        400
      );
    }
  }

  const benefit = computeCouponBenefit(coupon, sub, {
    shippingFee: settings.shippingFee,
    freeShippingThreshold: settings.freeShippingThreshold,
  });
  const response = ok({
    valid: true,
    coupon: {
      code: coupon.code,
      type: coupon.type,
      value: coupon.value,
      minOrder: coupon.minOrder,
      firstOrderOnly: Boolean(coupon.firstOrderOnly),
      autoApply: Boolean(coupon.autoApply),
    },
    discount: benefit.discount,
    freeShipping: benefit.freeShipping,
    shippingSaved: benefit.shippingSaved,
  });
  if (!existingDeviceId) setDeviceCookie(response, deviceId);
  return response;
}

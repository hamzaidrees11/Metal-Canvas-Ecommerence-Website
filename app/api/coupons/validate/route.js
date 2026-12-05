import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import { hasPreviousOrders } from "@/lib/coupons";
import { ok, fail, readJson } from "@/lib/api";
import { computeCouponBenefit, formatPKR } from "@/lib/store";

export async function POST(request) {
  const { code, subtotal, email, phone } = await readJson(request);
  const clean = String(code || "").trim().toUpperCase();
  const sub = Math.max(0, parseInt(subtotal, 10) || 0);
  if (!clean) return fail("Please enter a promo code.");

  const [coupon, user, settings] = await Promise.all([
    prisma.coupon.findUnique({ where: { code: clean } }),
    getCurrentUser(),
    getStoreSettings(),
  ]);
  if (!coupon || !coupon.active) return fail("Invalid or inactive promo code.", 404);
  if (coupon.expiresAt && coupon.expiresAt < new Date()) return fail("This promo code has expired.", 400);
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) return fail("This promo code has reached its usage limit.", 400);
  if (sub < coupon.minOrder) {
    return fail(`Minimum order of ${formatPKR(coupon.minOrder)} required for code ${coupon.code}.`, 400);
  }
  if (coupon.firstOrderOnly) {
    const hasPrior = await hasPreviousOrders(prisma, {
      userId: user?.id ?? null,
      email: email || user?.email || "",
      phone: phone || user?.phone || "",
    });
    if (hasPrior) {
      return fail(`Promo code ${coupon.code} is exclusively for first-time orders.`, 400);
    }
  }

  const benefit = computeCouponBenefit(coupon, sub, {
    shippingFee: settings.shippingFee,
    freeShippingThreshold: settings.freeShippingThreshold,
  });
  return ok({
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
}

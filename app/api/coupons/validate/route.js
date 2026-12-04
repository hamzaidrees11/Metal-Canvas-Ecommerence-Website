import { prisma } from "@/lib/prisma";
import { ok, fail, readJson } from "@/lib/api";
import { computeCouponDiscount, formatPKR } from "@/lib/store";

export async function POST(request) {
  const { code, subtotal } = await readJson(request);
  const clean = String(code || "").trim().toUpperCase();
  const sub = Math.max(0, parseInt(subtotal, 10) || 0);
  if (!clean) return fail("Please enter a promo code.");

  const coupon = await prisma.coupon.findUnique({ where: { code: clean } });
  if (!coupon || !coupon.active) return fail("Invalid or inactive promo code.", 404);
  if (coupon.expiresAt && coupon.expiresAt < new Date()) return fail("This promo code has expired.", 400);
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) return fail("This promo code has reached its usage limit.", 400);
  if (sub < coupon.minOrder) {
    return fail(`Minimum order of ${formatPKR(coupon.minOrder)} required for code ${coupon.code}.`, 400);
  }

  const discount = computeCouponDiscount(coupon, sub);
  return ok({
    valid: true,
    coupon: { code: coupon.code, type: coupon.type, value: coupon.value, minOrder: coupon.minOrder },
    discount,
  });
}

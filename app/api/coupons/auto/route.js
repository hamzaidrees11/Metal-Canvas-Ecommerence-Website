import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import { resolveAutoCouponForCustomer } from "@/lib/coupons";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { ok, fail, readJson } from "@/lib/api";

/**
 * POST /api/coupons/auto
 * Server-side resolver that verifies whether the customer is placing their first order
 * (by session userId, email, or normalized Pakistani phone) and returns the best eligible
 * auto-applied coupon (e.g. WELCOME10 or Free Shipping) plus any next unlock threshold.
 */
export async function POST(request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`coupon-auto:${ip}`, { limit: 60, windowMs: 10 * 60_000 });
  if (!rl.allowed) return fail("Too many requests. Please try again shortly.", 429);

  const body = await readJson(request);
  const subtotal = Math.max(0, parseInt(body?.subtotal, 10) || 0);
  const email = String(body?.email || "").trim();
  const phone = String(body?.phone || "").trim();

  try {
    const [user, settings] = await Promise.all([getCurrentUser(), getStoreSettings()]);
    const { isFirstOrder, best, nextUnlock } = await resolveAutoCouponForCustomer(prisma, {
      user,
      email,
      phone,
      subtotal,
      settings,
    });

    return ok({
      isFirstOrder,
      autoCoupon: best,
      nextUnlock,
    });
  } catch {
    return ok({ isFirstOrder: true, autoCoupon: null, nextUnlock: null });
  }
}

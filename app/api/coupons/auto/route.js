import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import { getDeviceIdFromCookies, resolveAutoCouponForCustomer, setDeviceCookie } from "@/lib/coupons";
import { createDeviceId } from "@/lib/coupon-guard-core";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { ok, fail, readJson } from "@/lib/api";

/**
 * POST /api/coupons/auto
 * Multi-signal server-side resolver that verifies first-order eligibility across
 * userId, canonical email (Gmail dot/plus-safe), normalized phone, delivery address,
 * signed HttpOnly device cookie (mc_did), and 7-day IP cooldown.
 */
export async function POST(request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`coupon-auto:${ip}`, { limit: 60, windowMs: 10 * 60_000 });
  if (!rl.allowed) return fail("Too many requests. Please try again shortly.", 429);

  const body = await readJson(request);
  const subtotal = Math.max(0, parseInt(body?.subtotal, 10) || 0);
  const email = String(body?.email || "").trim();
  const phone = String(body?.phone || "").trim();
  const address = String(body?.address || "").trim();
  const city = String(body?.city || "").trim();
  const province = String(body?.province || "").trim();

  const existingDeviceId = await getDeviceIdFromCookies();
  const deviceId = existingDeviceId || createDeviceId();

  try {
    const [user, settings] = await Promise.all([getCurrentUser(), getStoreSettings()]);
    const { isFirstOrder, best, nextUnlock } = await resolveAutoCouponForCustomer(prisma, {
      user,
      email,
      phone,
      address,
      city,
      province,
      deviceId,
      ip,
      subtotal,
      settings,
    });

    const response = ok({
      isFirstOrder,
      autoCoupon: best,
      nextUnlock,
    });
    if (!existingDeviceId) setDeviceCookie(response, deviceId);
    return response;
  } catch {
    const response = ok({ isFirstOrder: true, autoCoupon: null, nextUnlock: null });
    if (!existingDeviceId) setDeviceCookie(response, deviceId);
    return response;
  }
}

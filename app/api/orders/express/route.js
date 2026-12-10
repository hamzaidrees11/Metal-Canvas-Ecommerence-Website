import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import { getStoreSettings } from "@/lib/settings";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createOrderWithPayment } from "@/lib/order-service";
import { getDeviceIdFromCookies, setDeviceCookie } from "@/lib/coupons";
import { createDeviceId } from "@/lib/coupon-guard-core";

// POST /api/orders/express -> True 1-Click Buy Now using logged-in user's saved address & saved card
export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return fail("Please log in to use 1-Click Express Checkout.", 401);

  const ip = getClientIp(request);
  const rl = checkRateLimit(`express:${user.id}:${ip}`, { limit: 15, windowMs: 15 * 60_000 });
  if (!rl.allowed) return fail(`Too many express checkout attempts. Try again in ${rl.retryAfterSeconds}s.`, 429);

  const [body, settings, defaultCard, existingDeviceId] = await Promise.all([
    readJson(request),
    getStoreSettings(),
    prisma.savedCard.findFirst({
      where: { userId: user.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    }),
    getDeviceIdFromCookies(),
  ]);
  const deviceId = existingDeviceId || createDeviceId();

  if (!user.address || !user.city || !user.province || !user.phone) {
    return ok(
      {
        error: "Add your default delivery address and mobile number once to unlock 1-Click Checkout.",
        code: "ADDRESS_REQUIRED",
      },
      400
    );
  }

  const paymentMethod = body.paymentMethod === "COD" ? "COD" : "CARD";
  if (paymentMethod === "CARD" && !settings.cardPaymentEnabled) {
    return fail("Credit / Debit Card payments are currently disabled.", 400);
  }
  const chosenCardId = body.savedCardId || defaultCard?.id || null;

  if (paymentMethod === "CARD" && !chosenCardId) {
    return ok(
      {
        error: "Add a payment card once to unlock 1-Click Checkout.",
        code: "CARD_REQUIRED",
      },
      400
    );
  }

  const rawItems = Array.isArray(body.items)
    ? body.items
    : body.productId
    ? [
        {
          productId: body.productId,
          quantity: body.quantity || 1,
          variantLabel: body.variantLabel || null,
          selectedImage: body.selectedImage || null,
          customText: body.customText || null,
          customImage: body.customImage || null,
        },
      ]
    : [];

  const idempotencyKey = request.headers.get("idempotency-key") || body.idempotencyKey || null;

  const res = await createOrderWithPayment({
    customer: {
      name: user.name,
      email: user.email,
      phone: user.phone,
      address: user.address,
      city: user.city,
      province: user.province,
      postalCode: user.postalCode || "",
      notes: body.notes || "Placed via 1-Click Express Checkout",
    },
    rawItems,
    paymentMethod,
    savedCardId: paymentMethod === "CARD" ? chosenCardId : null,
    couponCode: body.couponCode || "",
    idempotencyKey,
    deviceId,
    clientIp: ip,
    user,
    settings,
  });

  if (res.error) return fail(res.error, res.status || 400);

  const response = ok(
    {
      orderNo: res.order.orderNo,
      accessToken: res.order.accessToken,
      status: res.order.status,
      paymentStatus: res.order.paymentStatus,
      total: res.order.total,
      cardBrand: res.order.cardBrand,
      cardLast4: res.order.cardLast4,
      ...(res.gatewayRedirectUrl ? { gatewayRedirectUrl: res.gatewayRedirectUrl } : {}),
      ...(res.duplicate ? { duplicate: true } : {}),
    },
    res.status || 201
  );
  if (!existingDeviceId) setDeviceCookie(response, deviceId);
  return response;
}

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import { getStoreSettings } from "@/lib/settings";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createOrderWithPayment } from "@/lib/order-service";
import { getDeviceIdFromCookies, setDeviceCookie } from "@/lib/coupons";
import { createDeviceId } from "@/lib/coupon-guard-core";

// GET /api/orders -> current user's orders (admins may pass ?all=1)
export async function GET(request) {
  const user = await getCurrentUser();
  if (!user) return fail("Please log in.", 401);
  const all = user.role === "ADMIN" && request.nextUrl.searchParams.get("all") === "1";
  const orders = await prisma.order.findMany({
    where: all ? {} : { userId: user.id },
    include: { items: true },
    orderBy: { createdAt: "desc" },
  });
  return ok({ orders });
}

// POST /api/orders -> place an order (authenticated accounts only; supports Card / COD / Bank Transfer)
export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) {
    return fail("Please log in or create an account before checking out.", 401);
  }

  const ip = getClientIp(request);
  const rl = checkRateLimit(`order:${user.id}:${ip}`, { limit: 15, windowMs: 15 * 60_000 });
  if (!rl.allowed) return fail(`Too many order attempts. Please try again in ${rl.retryAfterSeconds}s.`, 429);

  const [body, settings, existingDeviceId] = await Promise.all([
    readJson(request),
    getStoreSettings(),
    getDeviceIdFromCookies(),
  ]);
  const deviceId = existingDeviceId || createDeviceId();
  const idempotencyKey = request.headers.get("idempotency-key") || body.idempotencyKey || null;

  const res = await createOrderWithPayment({
    customer: {
      name: body.name,
      email: body.email,
      phone: body.phone,
      address: body.address,
      city: body.city,
      province: body.province,
      postalCode: body.postalCode,
      notes: body.notes,
    },
    rawItems: body.items,
    paymentMethod: body.paymentMethod,
    paymentRef: body.paymentRef || "",
    receiptImage: body.receiptImage || "",
    senderBank: body.senderBank || "",
    senderName: body.senderName || "",
    savedCardId: body.savedCardId || null,
    newCard: body.card || null,
    saveCard: Boolean(body.saveCard),
    saveAddress: body.saveAddress !== false,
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
      ...(res.gatewayRedirectUrl ? { gatewayRedirectUrl: res.gatewayRedirectUrl } : {}),
      ...(res.duplicate ? { duplicate: true } : {}),
    },
    res.status || 201
  );
  if (!existingDeviceId) setDeviceCookie(response, deviceId);
  return response;
}

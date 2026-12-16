import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import { normalizePakPhone } from "@/lib/store";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`track:${ip}`, { limit: 20, windowMs: 15 * 60_000 });
  if (!rl.allowed) return fail(`Too many lookup attempts. Please try again in ${rl.retryAfterSeconds}s.`, 429);

  const [{ orderNo, contact }, user] = await Promise.all([readJson(request), getCurrentUser()]);
  const cleanNo = String(orderNo || "").trim().toUpperCase();
  const cleanContact = String(contact || "").trim();

  if (!cleanNo) return fail("Please enter your Order Number.");

  const isAdmin = user?.role === "ADMIN";
  const userEmailLower = user?.email ? user.email.toLowerCase() : "";
  const userPhoneNorm = user?.phone ? normalizePakPhone(user.phone) : "";

  // Support tracking ANY Custom Design / External Order Number (CR-..., FB-..., IG-..., custom admin numbers)
  const cr = await prisma.customRequest.findUnique({
    where: { requestNo: cleanNo },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
  if (cr) {
    const isOwner = Boolean(
      user &&
        (cr.userId === user.id ||
          (cr.email && userEmailLower && cr.email.toLowerCase() === userEmailLower) ||
          (userPhoneNorm && normalizePakPhone(cr.phone) === userPhoneNorm))
    );
    const emailMatch = Boolean(cleanContact && cr.email) && cleanContact.toLowerCase() === cr.email.toLowerCase();
    const phoneMatch = Boolean(cleanContact) && normalizePakPhone(cleanContact) === normalizePakPhone(cr.phone);
    if (!isAdmin && !isOwner && !emailMatch && !phoneMatch) {
      return fail(
        cleanContact
          ? "No custom order matched those details. Check your Order Number and mobile number/email."
          : "Please also enter the mobile number or email used on this order to verify access.",
        cleanContact ? 404 : 400
      );
    }
    return ok({
      kind: "custom",
      customRequest: {
        requestNo: cr.requestNo,
        name: cr.name,
        email: cr.email,
        phone: cr.phone,
        city: cr.city,
        itemType: cr.itemType,
        dimensions: cr.dimensions,
        finish: cr.finish,
        quantity: cr.quantity,
        description: cr.description,
        referenceImgs: cr.referenceImgs,
        proofImage: cr.proofImage,
        readyImage: cr.readyImage,
        status: cr.status,
        quotedPrice: cr.quotedPrice,
        adminNotes: cr.adminNotes,
        paymentMethod: cr.paymentMethod,
        paymentRef: cr.paymentRef,
        paymentStatus: cr.paymentStatus,
        cardBrand: cr.cardBrand,
        cardLast4: cr.cardLast4,
        paidAmount: cr.paidAmount,
        advanceAmount: cr.advanceAmount,
        advancePaymentMethod: cr.advancePaymentMethod,
        advancePaymentRef: cr.advancePaymentRef,
        advancePaidAt: cr.advancePaidAt,
        balanceAmount: cr.balanceAmount,
        balancePaymentMethod: cr.balancePaymentMethod,
        balancePaymentRef: cr.balancePaymentRef,
        balancePaidAt: cr.balancePaidAt,
        approvedAt: cr.approvedAt,
        paidAt: cr.paidAt,
        messages: cr.messages,
        createdAt: cr.createdAt,
        updatedAt: cr.updatedAt,
      },
    });
  }

  const order = await prisma.order.findUnique({
    where: { orderNo: cleanNo },
    include: { items: true },
  });

  if (!order) return fail("No order matched those details. Please check your Order Number and phone/email.", 404);

  const isOrderOwner = Boolean(
    user &&
      (order.userId === user.id ||
        (order.email && userEmailLower && order.email.toLowerCase() === userEmailLower) ||
        (userPhoneNorm && normalizePakPhone(order.phone) === userPhoneNorm))
  );
  const emailMatch = Boolean(cleanContact && order.email) && cleanContact.toLowerCase() === order.email.toLowerCase();
  const phoneMatch = Boolean(cleanContact) && normalizePakPhone(cleanContact) === normalizePakPhone(order.phone);
  if (!isAdmin && !isOrderOwner && !emailMatch && !phoneMatch) {
    return fail(
      cleanContact
        ? "No order matched those details. Please check your Order Number and phone/email."
        : "Please also enter the mobile number or email used on this order to verify access.",
      cleanContact ? 404 : 400
    );
  }

  return ok({
    kind: "order",
    order: {
      orderNo: order.orderNo,
      name: order.name,
      city: order.city,
      province: order.province,
      address: order.address,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      paymentRef: order.paymentRef,
      cardBrand: order.cardBrand,
      cardLast4: order.cardLast4,
      status: order.status,
      canCancel: order.status === "PENDING",
      courier: order.courier,
      trackingNo: order.trackingNo,
      couponCode: order.couponCode,
      discount: order.discount,
      subtotal: order.subtotal,
      shipping: order.shipping,
      total: order.total,
      createdAt: order.createdAt,
      items: order.items,
    },
  });
}

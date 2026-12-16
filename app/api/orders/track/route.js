import { prisma } from "@/lib/prisma";
import { ok, fail, readJson } from "@/lib/api";
import { normalizePakPhone } from "@/lib/store";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`track:${ip}`, { limit: 20, windowMs: 15 * 60_000 });
  if (!rl.allowed) return fail(`Too many lookup attempts. Please try again in ${rl.retryAfterSeconds}s.`, 429);

  const { orderNo, contact } = await readJson(request);
  const cleanNo = String(orderNo || "").trim().toUpperCase();
  const cleanContact = String(contact || "").trim();

  if (!cleanNo || !cleanContact) return fail("Please enter both your Order/Request Number and Phone or Email.");

  // Support tracking & managing Custom Design Requests (CR-...) directly on /track!
  if (cleanNo.startsWith("CR-")) {
    const cr = await prisma.customRequest.findUnique({
      where: { requestNo: cleanNo },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!cr) return fail("No custom design request matched those details. Check your Request Number and phone/email.", 404);
    const emailMatch = Boolean(cr.email) && cleanContact.toLowerCase() === cr.email.toLowerCase();
    const phoneMatch = normalizePakPhone(cleanContact) === normalizePakPhone(cr.phone);
    if (!emailMatch && !phoneMatch) {
      return fail("No custom design request matched those details. Check your Request Number and phone/email.", 404);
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

  const emailMatch = cleanContact.toLowerCase() === order.email.toLowerCase();
  const phoneMatch = normalizePakPhone(cleanContact) === normalizePakPhone(order.phone);
  if (!emailMatch && !phoneMatch) {
    return fail("No order matched those details. Please check your Order Number and phone/email.", 404);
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

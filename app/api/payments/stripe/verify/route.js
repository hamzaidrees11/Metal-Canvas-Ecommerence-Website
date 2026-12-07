import { NextResponse } from "next/server";
import { verifyStripeCheckoutSession } from "@/lib/card-charge";
import { settleVerifiedGatewayPayment } from "@/lib/payment-settlement";
import { getCanonicalBase } from "@/lib/seo";

// GET /api/payments/stripe/verify -> Server-side Stripe Checkout verification before marking any order PAID
export async function GET(request) {
  const base = getCanonicalBase(process.env);
  const sp = request.nextUrl.searchParams;
  const sessionId = sp.get("session_id") || "";
  const orderNoParam = sp.get("orderNo") || "";
  const entityType = sp.get("type") || "order";
  const accessToken = sp.get("token") || "";

  const verified = await verifyStripeCheckoutSession(sessionId);
  const orderNo = verified.ok && verified.orderNo ? verified.orderNo : orderNoParam;

  if (!verified.ok || !orderNo) {
    const failUrl = orderNo
      ? `${base}/order/${encodeURIComponent(orderNo)}?token=${encodeURIComponent(accessToken)}&paymentError=1`
      : `${base}/checkout`;
    return NextResponse.redirect(failUrl, 303);
  }

  await settleVerifiedGatewayPayment({
    orderNo,
    entityType,
    gatewayRef: verified.paymentIntentId || verified.sessionId,
    provider: "stripe",
  });

  const dest =
    entityType === "order"
      ? `${base}/order/${encodeURIComponent(orderNo)}?token=${encodeURIComponent(accessToken)}&paid=1`
      : `${base}/track?q=${encodeURIComponent(orderNo)}&paid=1`;
  return NextResponse.redirect(dest, 303);
}

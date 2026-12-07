import { NextResponse } from "next/server";
import { getSafepayConfig, verifySafepayTrackerSignature } from "@/lib/card-charge";
import { settleVerifiedGatewayPayment } from "@/lib/payment-settlement";
import { getCanonicalBase } from "@/lib/seo";

async function handleCallback(request) {
  const cfg = getSafepayConfig();
  const base = getCanonicalBase(process.env);
  const sp = request.nextUrl.searchParams;
  let tracker = sp.get("tracker") || sp.get("beacon") || "";
  let sig = sp.get("sig") || "";
  let orderNo = sp.get("orderNo") || sp.get("order_id") || "";
  const entityType = sp.get("type") || "order";
  const accessToken = sp.get("token") || "";

  if (request.method === "POST") {
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
      const fd = await request.formData().catch(() => null);
      if (fd) {
        tracker = String(fd.get("tracker") || fd.get("beacon") || tracker);
        sig = String(fd.get("sig") || sig);
        orderNo = String(fd.get("order_id") || orderNo);
      }
    } else {
      const body = await request.json().catch(() => null);
      if (body && typeof body === "object") {
        tracker = String(body.tracker || body.beacon || tracker);
        sig = String(body.sig || sig);
        orderNo = String(body.order_id || orderNo);
      }
    }
  }

  if (!cfg.configured || !verifySafepayTrackerSignature(tracker, sig, cfg.webhookSecret)) {
    const failUrl = orderNo
      ? `${base}/order/${encodeURIComponent(orderNo)}?token=${encodeURIComponent(accessToken)}&paymentError=1`
      : `${base}/checkout`;
    return NextResponse.redirect(failUrl, 303);
  }

  await settleVerifiedGatewayPayment({
    orderNo,
    entityType,
    gatewayRef: tracker,
    provider: "safepay",
  });

  const dest =
    entityType === "order" && orderNo
      ? `${base}/order/${encodeURIComponent(orderNo)}?token=${encodeURIComponent(accessToken)}&paid=1`
      : `${base}/track?q=${encodeURIComponent(orderNo)}&paid=1`;
  return NextResponse.redirect(dest, 303);
}

export async function POST(request) {
  return handleCallback(request);
}

export async function GET(request) {
  return handleCallback(request);
}

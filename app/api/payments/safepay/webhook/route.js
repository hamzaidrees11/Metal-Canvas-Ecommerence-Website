import { NextResponse } from "next/server";
import { getSafepayConfig, verifySafepayWebhookSignature } from "@/lib/card-charge";
import { settleVerifiedGatewayPayment } from "@/lib/payment-settlement";
import { prisma } from "@/lib/prisma";

// POST /api/payments/safepay/webhook -> Cryptographically verified async payment confirmation from Safepay Pakistan
export async function POST(request) {
  const cfg = getSafepayConfig();
  if (!cfg.configured) {
    return NextResponse.json({ error: "Safepay gateway is not configured." }, { status: 503 });
  }

  const signature = request.headers.get("x-sfpy-signature") || "";
  const rawBody = await request.text();
  if (!verifySafepayWebhookSignature(rawBody, signature, cfg.webhookSecret)) {
    return NextResponse.json({ error: "Invalid Safepay webhook signature." }, { status: 401 });
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const eventType = String(event?.type || "").toLowerCase();
  const data = event?.data || {};
  const tracker = String(data.tracker || data.token || "").trim();
  const orderId = String(data?.notification?.metadata?.order_id || data?.order_id || "").trim();

  if (eventType.includes("succeeded") || eventType.includes("paid") || data?.state === "TRACKER_ENDED") {
    let targetOrderNo = orderId;
    let entityType = "order";

    if (!targetOrderNo && tracker) {
      const ord = await prisma.order.findFirst({ where: { paymentRef: tracker }, select: { orderNo: true } });
      if (ord) {
        targetOrderNo = ord.orderNo;
      } else {
        const cr = await prisma.customRequest.findFirst({
          where: { OR: [{ advancePaymentRef: tracker }, { balancePaymentRef: tracker }, { paymentRef: tracker }] },
          select: { requestNo: true, balancePaymentRef: true },
        });
        if (cr) {
          targetOrderNo = cr.requestNo;
          entityType = cr.balancePaymentRef === tracker ? "custom_balance" : "custom_advance";
        }
      }
    }

    if (targetOrderNo && tracker) {
      await settleVerifiedGatewayPayment({
        orderNo: targetOrderNo,
        entityType,
        gatewayRef: tracker,
        provider: "safepay",
      });
    }
  }

  return NextResponse.json({ received: true }, { status: 200 });
}

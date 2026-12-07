import "server-only";
import { prisma } from "./prisma";
import { getStoreSettings } from "./settings";
import { sendCustomPaidEmail, sendOrderConfirmationEmail } from "./email";
import { formatPKR } from "./store";

/**
 * Idempotently marks an Order or CustomRequest milestone as PAID after cryptographic
 * confirmation from a live card payment gateway (Safepay Pakistan or Stripe).
 */
export async function settleVerifiedGatewayPayment({
  orderNo,
  entityType = "order",
  gatewayRef,
  provider = "safepay",
}) {
  const refNo = String(orderNo || "").trim();
  const txRef = String(gatewayRef || "").trim();
  if (!refNo || !txRef) return { ok: false, error: "Missing order or gateway reference." };

  const settings = await getStoreSettings();
  const now = new Date();

  if (entityType === "custom_advance" || entityType === "custom_balance") {
    const cr = await prisma.customRequest.findUnique({ where: { requestNo: refNo } });
    if (!cr) return { ok: false, error: "Custom request not found." };

    if (entityType === "custom_advance") {
      if (["ADVANCE_PAID", "BALANCE_PENDING_VERIFICATION", "PAID"].includes(cr.paymentStatus)) {
        return { ok: true, alreadyPaid: true, customRequest: cr };
      }
      const updated = await prisma.customRequest.update({
        where: { id: cr.id },
        data: {
          status: "APPROVED",
          paymentStatus: "ADVANCE_PAID",
          paymentRef: txRef,
          advancePaymentRef: txRef,
          advancePaidAt: now,
          paidAmount: cr.advanceAmount || cr.paidAmount || 0,
        },
        include: { messages: { orderBy: { createdAt: "asc" } } },
      });
      await prisma.customRequestMessage.create({
        data: {
          customRequestId: cr.id,
          senderRole: "ADMIN",
          senderName: "Payment Gateway",
          body: `✓ Verified 60% advance (${formatPKR(updated.advanceAmount || 0)}) received via ${provider.toUpperCase()} (Ref: ${txRef}).`,
        },
      });
      sendCustomPaidEmail(updated, settings, { stage: "ADVANCE" }).catch(() => null);
      return { ok: true, customRequest: updated };
    }

    if (cr.paymentStatus === "PAID") {
      return { ok: true, alreadyPaid: true, customRequest: cr };
    }
    const updated = await prisma.customRequest.update({
      where: { id: cr.id },
      data: {
        paymentStatus: "PAID",
        balancePaymentRef: txRef,
        balancePaidAt: now,
        paidAmount: cr.quotedPrice || cr.paidAmount || 0,
        paidAt: now,
      },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    await prisma.customRequestMessage.create({
      data: {
        customRequestId: cr.id,
        senderRole: "ADMIN",
        senderName: "Payment Gateway",
        body: `✓ Verified 40% final balance (${formatPKR(updated.balanceAmount || 0)}) received via ${provider.toUpperCase()} (Ref: ${txRef}). Order is 100% paid!`,
      },
    });
    sendCustomPaidEmail(updated, settings, { stage: "BALANCE" }).catch(() => null);
    return { ok: true, customRequest: updated };
  }

  const order = await prisma.order.findUnique({
    where: { orderNo: refNo },
    include: { items: true },
  });
  if (!order) return { ok: false, error: "Order not found." };
  if (order.paymentStatus === "PAID") {
    return { ok: true, alreadyPaid: true, order };
  }

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: {
      paymentStatus: "PAID",
      status: order.status === "PENDING" ? "CONFIRMED" : order.status,
      paymentRef: txRef,
      paidAt: now,
    },
    include: { items: true },
  });
  sendOrderConfirmationEmail(updated, settings).catch(() => null);
  return { ok: true, order: updated };
}

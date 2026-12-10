import { formatPKR, getCustomPaymentState } from "./store.js";

/**
 * Canonical 6-stage lifecycle for Custom Design Orders.
 * Shared across Admin Workshop Panel, Customer Account, and Order Tracking
 * so both sides see identical stage names, order, and progress.
 */
export const CUSTOM_STAGE_STEPS = [
  {
    key: "NEW",
    stepNo: 1,
    shortLabel: "Submitted",
    label: "Design Brief Received",
    adminLabel: "New Brief",
    customerDesc: "Workshop reviewing specs",
  },
  {
    key: "QUOTED",
    stepNo: 2,
    shortLabel: "Receipt Sent",
    label: "Official Receipt & Quote",
    adminLabel: "Quoted",
    customerDesc: "60% advance due",
  },
  {
    key: "APPROVED",
    stepNo: 3,
    shortLabel: "60% Approved",
    label: "Approved (60% Advance)",
    adminLabel: "Approved",
    customerDesc: "Order confirmed",
  },
  {
    key: "IN_PRODUCTION",
    stepNo: 4,
    shortLabel: "Crafting",
    label: "In Workshop Production",
    adminLabel: "In Production",
    customerDesc: "Cutting, welding & finish",
  },
  {
    key: "READY_FOR_BALANCE",
    stepNo: 5,
    shortLabel: "Ready (40%)",
    label: "Product Ready · 40% Due",
    adminLabel: "Ready · 40% Due",
    customerDesc: "Inspect & pay 40% balance",
  },
  {
    key: "COMPLETED",
    stepNo: 6,
    shortLabel: "Dispatched",
    label: "Completed & Dispatched",
    adminLabel: "Completed",
    customerDesc: "100% paid & delivered",
  },
];

/**
 * Computes complete stage progress, customer guidance banner, and recommended
 * one-click Admin approval / stage-transition actions for a CustomRequest.
 */
export function getCustomStageProgress(req = {}) {
  const status = String(req?.status || "NEW");
  const isDeclined = status === "DECLINED";
  const rawIdx = CUSTOM_STAGE_STEPS.findIndex((s) => s.key === status);
  const stepIndex = isDeclined ? -1 : rawIdx >= 0 ? rawIdx : 0;
  const totalSteps = CUSTOM_STAGE_STEPS.length;
  const percent = isDeclined
    ? 0
    : Math.round(((stepIndex + 1) / totalSteps) * 100);
  const currentStep = isDeclined ? null : CUSTOM_STAGE_STEPS[stepIndex] || CUSTOM_STAGE_STEPS[0];
  const pay = getCustomPaymentState(req);

  // Customer-friendly status headline & plain-language guidance
  let customerHeadline = "Design Brief Received";
  let customerHint =
    "Our workshop has received your custom design brief and reference photos. We will prepare and email your itemized Metal Canvas Original Receipt shortly (within 24 hours).";
  let customerTone = "neutral"; // neutral | action | waiting | active | success | danger

  if (isDeclined) {
    customerHeadline = "Request Declined or Closed";
    customerHint =
      "This custom design request is currently closed. Send a message below if you would like our workshop to revise the quote or specifications.";
    customerTone = "danger";
  } else if (status === "COMPLETED") {
    customerHeadline = "Completed & Dispatched — 100% Paid";
    customerHint =
      "Thank you for ordering with Metal Canvas! Your finished custom piece is 100% paid and dispatched to your delivery city.";
    customerTone = "success";
  } else if (pay.isBalancePending) {
    customerHeadline = "40% Final Balance Submitted — Verification Pending";
    customerHint =
      "We received your remaining 40% Bank Transfer reference. Our admin team will verify it shortly and dispatch your finished piece immediately.";
    customerTone = "waiting";
  } else if (status === "READY_FOR_BALANCE" && pay.isBalancePaid) {
    customerHeadline = "100% Paid — Preparing for Final Dispatch";
    customerHint =
      "Your final 40% balance is verified. Our workshop is packing your finished custom piece for delivery.";
    customerTone = "success";
  } else if (status === "READY_FOR_BALANCE") {
    customerHeadline = "Your Custom Piece Is Ready! — 40% Final Balance Due";
    customerHint = `Please review the finished product photo below and pay the remaining 40% balance (${formatPKR(pay.balanceAmount)}) online so we can dispatch your order.`;
    customerTone = "action";
  } else if (status === "IN_PRODUCTION") {
    customerHeadline = "Currently Being Crafted in Our Workshop";
    customerHint =
      "Your 60% advance is verified and our craftsmen are actively cutting, welding, and finishing your piece. Once complete, we will upload a finished photo here for the final 40% payment.";
    customerTone = "active";
  } else if (pay.isAdvancePending) {
    customerHeadline = "60% Advance Submitted — Awaiting Admin Approval";
    customerHint =
      "We have received your 60% Bank Transfer reference. As soon as our workshop verifies the transfer, crafting will begin right away.";
    customerTone = "waiting";
  } else if (status === "APPROVED" && pay.isAdvancePaid) {
    customerHeadline = "60% Advance Verified — Queued for Fabrication";
    customerHint =
      "Your mandatory 60% advance is confirmed! Your custom order is approved and scheduled to enter active workshop production next.";
    customerTone = "active";
  } else if (status === "QUOTED" && pay.total > 0) {
    customerHeadline = "Official Receipt Ready — Action Needed (60% Advance)";
    customerHint = `Review your itemized Metal Canvas Original Receipt below and pay the mandatory 60% advance (${formatPKR(pay.advanceAmount)}) online to confirm and start workshop fabrication.`;
    customerTone = "action";
  }

  // Admin 1-click recommended next approval / transition action
  let adminSummary = "";
  let adminAttention = false;
  let adminPrimaryAction = null;
  let adminSecondaryAction = null;

  if (isDeclined) {
    adminSummary = "This request was declined/closed. You can reopen it to Quoted or New Brief below if the customer requests a revision.";
    adminPrimaryAction = {
      id: "reopen",
      label: "Reopen as New Brief",
      nextStatus: "NEW",
      nextPaymentStatus: pay.paymentStatus,
      tone: "ghost",
    };
  } else if (status === "NEW") {
    adminAttention = true;
    adminSummary =
      "Step 1: Review the customer brief & reference photos, then build and send the Official Metal Canvas Receipt with city shipping.";
    adminPrimaryAction = {
      id: "open-receipt",
      label: "Build & Send Official Receipt",
      actionType: "OPEN_RECEIPT",
      tone: "brass",
    };
  } else if (pay.isAdvancePending) {
    adminAttention = true;
    adminSummary = `Customer submitted 60% advance (${formatPKR(pay.advanceAmount)}). Verify the Bank Transfer reference and approve to start workshop crafting.`;
    adminPrimaryAction = {
      id: "approve-advance-start",
      label: "✓ Verify 60% Advance & Start Production",
      nextStatus: "IN_PRODUCTION",
      nextPaymentStatus: "ADVANCE_PAID",
      tone: "brass",
    };
    adminSecondaryAction = {
      id: "approve-advance-only",
      label: "Verify 60% Only (Keep Approved)",
      nextStatus: "APPROVED",
      nextPaymentStatus: "ADVANCE_PAID",
      tone: "ghost",
    };
  } else if (status === "QUOTED" && !pay.isAdvancePaid) {
    adminSummary = `Official Receipt (${formatPKR(pay.total)}) sent to customer. Waiting for mandatory 60% advance (${formatPKR(pay.advanceAmount)}).`;
    if (pay.total > 0) {
      adminPrimaryAction = {
        id: "manual-advance-approve",
        label: "✓ Mark 60% Advance Received & Approve",
        nextStatus: "APPROVED",
        nextPaymentStatus: "ADVANCE_PAID",
        tone: "ghost",
      };
    }
  } else if (status === "APPROVED" && pay.isAdvancePaid) {
    adminAttention = true;
    adminSummary = "60% advance is verified. Move this order into active workshop fabrication when ready.";
    adminPrimaryAction = {
      id: "start-production",
      label: "▶ Start Workshop Production",
      nextStatus: "IN_PRODUCTION",
      nextPaymentStatus: "ADVANCE_PAID",
      tone: "brass",
    };
  } else if (status === "IN_PRODUCTION") {
    adminSummary = `Fabrication in progress. When the piece is finished, upload a Finished Photo and request the remaining 40% balance (${formatPKR(pay.balanceAmount)}).`;
    adminPrimaryAction = {
      id: "mark-ready",
      label: "✓ Mark Product Ready (Request 40% Balance)",
      nextStatus: "READY_FOR_BALANCE",
      nextPaymentStatus: pay.paymentStatus,
      tone: "brass",
    };
  } else if (pay.isBalancePending) {
    adminAttention = true;
    adminSummary = `Customer submitted remaining 40% balance (${formatPKR(pay.balanceAmount)}). Verify the Bank Transfer reference to mark 100% Paid and dispatch.`;
    adminPrimaryAction = {
      id: "verify-balance-complete",
      label: "✓ Verify 40% Balance & Complete Order",
      nextStatus: "COMPLETED",
      nextPaymentStatus: "PAID",
      tone: "brass",
    };
    adminSecondaryAction = {
      id: "verify-balance-only",
      label: "Verify 40% Only (Keep Ready)",
      nextStatus: "READY_FOR_BALANCE",
      nextPaymentStatus: "PAID",
      tone: "ghost",
    };
  } else if (status === "READY_FOR_BALANCE" && pay.isBalancePaid) {
    adminAttention = true;
    adminSummary = "100% payment verified! Mark this custom order Completed & Dispatched once sent out for delivery.";
    adminPrimaryAction = {
      id: "mark-completed",
      label: "✓ Mark Completed & Dispatched",
      nextStatus: "COMPLETED",
      nextPaymentStatus: "PAID",
      tone: "brass",
    };
  } else if (status === "READY_FOR_BALANCE") {
    adminSummary = `Product is marked ready. Waiting for customer's remaining 40% final balance (${formatPKR(pay.balanceAmount)}) prior to dispatch.`;
    adminPrimaryAction = {
      id: "manual-balance-complete",
      label: "✓ Mark 40% Paid & Complete Order",
      nextStatus: "COMPLETED",
      nextPaymentStatus: "PAID",
      tone: "ghost",
    };
  } else if (status === "COMPLETED") {
    adminSummary = "Order is 100% paid, completed, and dispatched. Customer can download/print their Original Receipt anytime.";
  }

  return {
    status,
    isDeclined,
    stepIndex,
    totalSteps,
    percent,
    currentStep,
    pay,
    customerHeadline,
    customerHint,
    customerTone,
    adminSummary,
    adminAttention,
    adminPrimaryAction,
    adminSecondaryAction,
  };
}

/**
 * Extracts customer-uploaded Bank Transfer receipt screenshot URLs (stored losslessly
 * on CustomRequestMessage.attachmentUrl) for Stage 1 (60% advance) and Stage 2 (40% balance).
 */
export function extractPaymentReceiptImages(messages = []) {
  const list = Array.isArray(messages) ? messages : [];
  let advanceReceiptUrl = "";
  let balanceReceiptUrl = "";

  for (const m of list) {
    if (!m || m.senderRole !== "CUSTOMER" || !m.attachmentUrl) continue;
    const body = String(m.body || "").toLowerCase();
    if (body.includes("40%") || body.includes("final balance") || body.includes("remaining 40")) {
      balanceReceiptUrl = m.attachmentUrl;
    } else if (body.includes("60%") || body.includes("advance")) {
      advanceReceiptUrl = m.attachmentUrl;
    } else if (!advanceReceiptUrl) {
      advanceReceiptUrl = m.attachmentUrl;
    }
  }

  return { advanceReceiptUrl, balanceReceiptUrl };
}

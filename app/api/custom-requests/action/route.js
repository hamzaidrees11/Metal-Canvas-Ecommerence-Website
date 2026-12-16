import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import {
  computeCustomPaymentSplit,
  formatPKR,
  getCustomPaymentState,
  isAllowedUploadUrl,
  normalizePakPhone,
} from "@/lib/store";
import { makeCardFingerprint, validateCardInput } from "@/lib/card-utils";
import { validateBankTransferInput } from "@/lib/payment-validation";
import { authorizeCardPayment, getPaymentGatewayStatus } from "@/lib/card-charge";
import { getStoreSettings } from "@/lib/settings";
import { sendCustomMessageEmail, sendCustomPaidEmail } from "@/lib/email";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

async function saveCardIfRequested(user, validatedNewCard) {
  if (!user || !validatedNewCard) return;
  const fp = makeCardFingerprint(
    user.id,
    validatedNewCard.brand,
    validatedNewCard.last4,
    validatedNewCard.expMonth,
    validatedNewCard.expYear
  );
  const count = await prisma.savedCard.count({ where: { userId: user.id } });
  if (count >= 6) return;
  await prisma
    .$transaction(async (tx) => {
      await tx.savedCard.updateMany({ where: { userId: user.id }, data: { isDefault: false } });
      await tx.savedCard.upsert({
        where: { userId_fingerprint: { userId: user.id, fingerprint: fp } },
        update: { holderName: validatedNewCard.holderName, isDefault: true },
        create: { userId: user.id, ...validatedNewCard, fingerprint: fp, isDefault: true },
      });
    })
    .catch(() => null);
}

async function authorizeCustomMilestone({ body, user, cr, amountPkr, stageLabel, entityType, settings }) {
  const paymentMethod = String(body.paymentMethod || "").toUpperCase();
  const cardEnabled = Boolean(settings?.cardPaymentEnabled);
  if (!["CARD", "BANK"].includes(paymentMethod)) {
    return {
      error: cardEnabled ? "Choose Card or Bank Transfer to pay online." : "Please pay via Bank Transfer.",
      status: 400,
    };
  }
  if (paymentMethod === "CARD" && !cardEnabled) {
    return { error: "Credit / Debit Card payments are currently disabled. Please pay via Bank Transfer.", status: 400 };
  }

  let paymentRef = String(body.paymentRef || "").trim();
  let cardBrand = null;
  let cardLast4 = null;
  let validatedNewCard = null;
  let savedCard = null;
  let gatewayRedirectUrl = null;
  const gateway = getPaymentGatewayStatus();

  if (paymentMethod === "CARD") {
    if (body.savedCardId) {
      if (!user) return { error: "Please log in to use a saved card.", status: 401 };
      const cid = parseInt(body.savedCardId, 10);
      savedCard = await prisma.savedCard.findFirst({ where: { id: cid, userId: user.id } });
      if (!savedCard) return { error: "Selected saved card not found.", status: 400 };
    } else if (body.card) {
      const check = validateCardInput(body.card, new Date(), {
        rejectTestCards: gateway.live && gateway.environment === "production",
      });
      if (check.error) return { error: check.error, status: 400 };
      validatedNewCard = check.card;
    } else if (!gateway.live) {
      return { error: "Select a saved card or enter valid card details.", status: 400 };
    }

    const charge = await authorizeCardPayment({
      amountPkr,
      description: `Custom Design ${cr.requestNo} (${stageLabel})`,
      savedCard,
      newCard: savedCard ? null : body.card,
      customerEmail: cr.email,
      orderNo: cr.requestNo,
      entityType,
    });
    if (!charge.ok) return { error: charge.error || "Card payment failed.", status: 400 };

    paymentRef = charge.paymentRef;
    cardBrand = charge.cardBrand;
    cardLast4 = charge.cardLast4;
    if (charge.requiresRedirect && charge.redirectUrl) {
      gatewayRedirectUrl = charge.redirectUrl;
    }
  } else {
    const rawReceipt = String(body.receiptImage || "").trim();
    const bankCheck = validateBankTransferInput(
      {
        senderBank: body.senderBank || "",
        senderName: body.senderName || "",
        receiptImage: rawReceipt,
      },
      { requireSenderDetails: true, requireReceipt: true, requireRef: false }
    );
    if (!bankCheck.ok) {
      return { error: bankCheck.error, status: 400 };
    }
    paymentRef = bankCheck.formattedRef;
  }

  return {
    paymentMethod,
    paymentRef,
    cardBrand,
    cardLast4,
    validatedNewCard,
    savedCard,
    gatewayRedirectUrl,
  };
}

// POST /api/custom-requests/action -> Customer online approval, 60% advance payment, 40% balance payment, decline, or workshop messaging
export async function POST(request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`cr-action:${ip}`, { limit: 25, windowMs: 15 * 60_000 });
  if (!rl.allowed) return fail(`Too many requests. Please try again in ${rl.retryAfterSeconds}s.`, 429);

  const [body, user, settings] = await Promise.all([readJson(request), getCurrentUser(), getStoreSettings()]);
  const requestNo = String(body.requestNo || "").trim().toUpperCase();
  const contact = String(body.contact || "").trim();
  const action = String(body.action || "").trim();

  if (!requestNo) return fail("Custom request number is required.");

  const cr = await prisma.customRequest.findUnique({
    where: { requestNo },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!cr) return fail("Custom request not found.", 404);

  const isOwner = Boolean(
    user &&
      (user.role === "ADMIN" ||
        cr.userId === user.id ||
        (cr.email && cr.email.toLowerCase() === user.email.toLowerCase()) ||
        (user.phone && normalizePakPhone(user.phone) === normalizePakPhone(cr.phone)))
  );
  const contactMatch =
    Boolean(contact) &&
    ((Boolean(cr.email) && contact.toLowerCase() === cr.email.toLowerCase()) ||
      normalizePakPhone(contact) === normalizePakPhone(cr.phone));

  if (!isOwner && !contactMatch) {
    return fail("Please verify your email or mobile number used on this request.", 403);
  }

  // Action 1: On-website Workshop Message Thread
  if (action === "message") {
    const text = String(body.message || "").trim();
    if (text.length < 2) return fail("Please enter a message.");
    const attachmentUrl = isAllowedUploadUrl(body.attachmentUrl) ? String(body.attachmentUrl).trim() : null;
    const msg = await prisma.customRequestMessage.create({
      data: {
        customRequestId: cr.id,
        senderRole: "CUSTOMER",
        senderName: user?.name || cr.name,
        body: text.slice(0, 2000),
        attachmentUrl,
      },
    });
    sendCustomMessageEmail(cr, msg, settings).catch(() => null);
    return ok({ message: msg }, 201);
  }

  // Action 2: Decline quote online
  if (action === "decline") {
    if (["ADVANCE_PAID", "BALANCE_PENDING_VERIFICATION", "PAID"].includes(cr.paymentStatus)) {
      return fail("Cannot decline after payment has been confirmed. Please message our workshop below.", 409);
    }
    const reason = String(body.reason || "").trim();
    const updated = await prisma.customRequest.update({
      where: { id: cr.id },
      data: { status: "DECLINED" },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (reason) {
      const msg = await prisma.customRequestMessage.create({
        data: {
          customRequestId: cr.id,
          senderRole: "CUSTOMER",
          senderName: user?.name || cr.name,
          body: `Quote declined: ${reason.slice(0, 1000)}`,
        },
      });
      sendCustomMessageEmail(updated, msg, settings).catch(() => null);
    }
    return ok({ customRequest: updated });
  }

  // Action 3: Stage 1 — Approve Quote & Pay Mandatory 60% Advance Online
  if (action === "approve_pay") {
    if (!cr.quotedPrice || cr.quotedPrice <= 0) {
      return fail("A quote price has not been set by our workshop yet.");
    }
    if (cr.paymentStatus === "PENDING_VERIFICATION") {
      return fail("Your 60% advance payment is already submitted and awaiting verification.", 409);
    }
    if (["ADVANCE_PAID", "BALANCE_PENDING_VERIFICATION", "PAID"].includes(cr.paymentStatus)) {
      return fail("The mandatory 60% advance for this custom design is already paid.", 409);
    }

    // Strictly compute the mandatory 60% advance and 40% balance on the server
    const { advanceAmount, balanceAmount } = computeCustomPaymentSplit(cr.quotedPrice);
    const auth = await authorizeCustomMilestone({
      body,
      user,
      cr,
      amountPkr: advanceAmount,
      stageLabel: "60% Mandatory Advance",
      entityType: "custom_advance",
      settings,
    });
    if (auth.error) return fail(auth.error, auth.status);

    const rawReceipt = String(body.receiptImage || "").trim();
    if (rawReceipt && !isAllowedUploadUrl(rawReceipt)) {
      return fail("Uploaded payment receipt must be a valid JPG, PNG, or WebP image.", 400);
    }
    const receiptAttachment = rawReceipt || null;

    const isInstantCardPaid = auth.paymentMethod === "CARD" && !auth.gatewayRedirectUrl;
    const now = new Date();
    const nextPaymentStatus = isInstantCardPaid ? "ADVANCE_PAID" : "PENDING_VERIFICATION";

    const updated = await prisma.$transaction(async (tx) => {
      await tx.customRequestMessage.create({
        data: {
          customRequestId: cr.id,
          senderRole: "CUSTOMER",
          senderName: user?.name || cr.name,
          body: isInstantCardPaid
            ? `Quote approved & 60% mandatory advance (${formatPKR(advanceAmount)}) paid instantly (${auth.cardBrand} •••• ${auth.cardLast4}, Ref: ${auth.paymentRef}). Remaining 40% balance (${formatPKR(balanceAmount)}) due when product is ready.`
            : auth.gatewayRedirectUrl
              ? `Quote approved — redirected to live Card Gateway for 60% mandatory advance (${formatPKR(advanceAmount)}, Ref: ${auth.paymentRef}).`
              : `Quote approved & 60% mandatory advance (${formatPKR(advanceAmount)}) submitted via Bank Transfer (${body.senderBank || "Bank"} · ${body.senderName || cr.name}) with payment receipt attached. Remaining 40% balance (${formatPKR(balanceAmount)}) due when product is ready.`,
          attachmentUrl: receiptAttachment,
        },
      });
      return tx.customRequest.update({
        where: { id: cr.id },
        data: {
          status: "APPROVED",
          approvedAt: now,
          paymentMethod: auth.paymentMethod,
          paymentRef: auth.paymentRef,
          paymentStatus: nextPaymentStatus,
          cardBrand: auth.cardBrand,
          cardLast4: auth.cardLast4,
          advanceAmount,
          advancePaymentMethod: auth.paymentMethod,
          advancePaymentRef: auth.paymentRef,
          advancePaidAt: isInstantCardPaid ? now : null,
          balanceAmount,
          paidAmount: isInstantCardPaid ? advanceAmount : 0,
        },
        include: { messages: { orderBy: { createdAt: "asc" } } },
      });
    });

    if (user && isInstantCardPaid && !auth.savedCard && auth.validatedNewCard && body.saveCard) {
      await saveCardIfRequested(user, auth.validatedNewCard);
    }

    if (!auth.gatewayRedirectUrl) {
      sendCustomPaidEmail(updated, settings, { stage: "ADVANCE" }).catch(() => null);
    }
    return ok({
      customRequest: updated,
      stage: "ADVANCE",
      chargedAmount: advanceAmount,
      ...(auth.gatewayRedirectUrl ? { gatewayRedirectUrl: auth.gatewayRedirectUrl } : {}),
    });
  }

  // Action 4: Stage 2 — Pay Remaining 40% Final Balance When Product Is Ready
  if (action === "pay_balance") {
    if (!cr.quotedPrice || cr.quotedPrice <= 0) {
      return fail("A quote price has not been set by our workshop yet.");
    }
    const payState = getCustomPaymentState(cr);
    if (!payState.isAdvancePaid) {
      return fail("The mandatory 60% advance payment must be completed and verified before paying the remaining 40% balance.", 400);
    }
    if (payState.isBalancePending) {
      return fail("Your remaining 40% balance payment is already submitted and awaiting verification.", 409);
    }
    if (payState.isBalancePaid) {
      return fail("This custom design order is already 100% paid.", 409);
    }

    const { advanceAmount, balanceAmount } = payState;
    const auth = await authorizeCustomMilestone({
      body,
      user,
      cr,
      amountPkr: balanceAmount,
      stageLabel: "40% Final Balance",
      entityType: "custom_balance",
      settings,
    });
    if (auth.error) return fail(auth.error, auth.status);

    const rawReceipt = String(body.receiptImage || "").trim();
    if (rawReceipt && !isAllowedUploadUrl(rawReceipt)) {
      return fail("Uploaded payment receipt must be a valid JPG, PNG, or WebP image.", 400);
    }
    const receiptAttachment = rawReceipt || null;

    const isInstantCardPaid = auth.paymentMethod === "CARD" && !auth.gatewayRedirectUrl;
    const now = new Date();
    const nextPaymentStatus = isInstantCardPaid ? "PAID" : "BALANCE_PENDING_VERIFICATION";

    const updated = await prisma.$transaction(async (tx) => {
      await tx.customRequestMessage.create({
        data: {
          customRequestId: cr.id,
          senderRole: "CUSTOMER",
          senderName: user?.name || cr.name,
          body: isInstantCardPaid
            ? `Remaining 40% final balance (${formatPKR(balanceAmount)}) paid instantly (${auth.cardBrand} •••• ${auth.cardLast4}, Ref: ${auth.paymentRef}). Total 100% (${formatPKR(cr.quotedPrice)}) paid — ready for dispatch!`
            : auth.gatewayRedirectUrl
              ? `Redirected to live Card Gateway for remaining 40% final balance (${formatPKR(balanceAmount)}, Ref: ${auth.paymentRef}).`
              : `Remaining 40% final balance (${formatPKR(balanceAmount)}) submitted via Bank Transfer (${body.senderBank || "Bank"} · ${body.senderName || cr.name}) with payment receipt attached for verification prior to dispatch.`,
          attachmentUrl: receiptAttachment,
        },
      });
      return tx.customRequest.update({
        where: { id: cr.id },
        data: {
          paymentStatus: nextPaymentStatus,
          advanceAmount,
          balanceAmount,
          balancePaymentMethod: auth.paymentMethod,
          balancePaymentRef: auth.paymentRef,
          balancePaidAt: isInstantCardPaid ? now : null,
          ...(isInstantCardPaid
            ? {
                paidAmount: cr.quotedPrice,
                paidAt: now,
                cardBrand: auth.cardBrand || cr.cardBrand,
                cardLast4: auth.cardLast4 || cr.cardLast4,
              }
            : {}),
        },
        include: { messages: { orderBy: { createdAt: "asc" } } },
      });
    });

    if (user && isInstantCardPaid && !auth.savedCard && auth.validatedNewCard && body.saveCard) {
      await saveCardIfRequested(user, auth.validatedNewCard);
    }

    if (!auth.gatewayRedirectUrl) {
      sendCustomPaidEmail(updated, settings, { stage: "BALANCE" }).catch(() => null);
    }
    return ok({
      customRequest: updated,
      stage: "BALANCE",
      chargedAmount: balanceAmount,
      ...(auth.gatewayRedirectUrl ? { gatewayRedirectUrl: auth.gatewayRedirectUrl } : {}),
    });
  }

  return fail("Unknown action.");
}

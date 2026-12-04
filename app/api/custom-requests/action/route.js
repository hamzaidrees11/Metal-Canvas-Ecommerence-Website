import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import { isAllowedUploadUrl, normalizePakPhone } from "@/lib/store";
import { makeCardFingerprint, validateCardInput } from "@/lib/card-utils";
import { authorizeCardPayment } from "@/lib/card-charge";
import { getStoreSettings } from "@/lib/settings";
import { sendCustomMessageEmail, sendCustomPaidEmail } from "@/lib/email";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

// POST /api/custom-requests/action -> Customer online approval, 1-click payment, decline, or workshop messaging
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
    user && (user.role === "ADMIN" || cr.userId === user.id || cr.email.toLowerCase() === user.email.toLowerCase())
  );
  const contactMatch =
    Boolean(contact) &&
    (contact.toLowerCase() === cr.email.toLowerCase() || normalizePakPhone(contact) === normalizePakPhone(cr.phone));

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

  // Action 3: Approve Quote & Pay Online (1-Click Card, New Card, Easypaisa, or Bank Transfer)
  if (action === "approve_pay") {
    if (!cr.quotedPrice || cr.quotedPrice <= 0) {
      return fail("A quote price has not been set by our workshop yet.");
    }
    if (cr.paymentStatus === "PAID") {
      return fail("This custom design quote is already paid.", 409);
    }

    const paymentMethod = String(body.paymentMethod || "").toUpperCase();
    if (!["CARD", "EASYPAISA", "BANK"].includes(paymentMethod)) {
      return fail("Choose Card, Easypaisa, or Bank Transfer to pay your custom quote online.");
    }

    let paymentRef = String(body.paymentRef || "").trim();
    let paymentStatus = "PENDING_VERIFICATION";
    let cardBrand = null;
    let cardLast4 = null;
    let paidAt = null;
    let validatedNewCard = null;
    let savedCard = null;

    if (paymentMethod === "CARD") {
      if (body.savedCardId) {
        if (!user) return fail("Please log in to use a saved card.", 401);
        const cid = parseInt(body.savedCardId, 10);
        savedCard = await prisma.savedCard.findFirst({ where: { id: cid, userId: user.id } });
        if (!savedCard) return fail("Selected saved card not found.");
      } else if (body.card) {
        const check = validateCardInput(body.card);
        if (check.error) return fail(check.error);
        validatedNewCard = check.card;
      } else {
        return fail("Select a saved card or enter your card details.");
      }

      const charge = await authorizeCardPayment({
        amountPkr: cr.quotedPrice,
        description: `Custom Design ${cr.requestNo}`,
        savedCard,
        newCard: savedCard ? null : body.card,
        customerEmail: cr.email,
      });
      if (!charge.ok) return fail(charge.error || "Card payment failed.");

      paymentRef = charge.paymentRef;
      paymentStatus = "PAID";
      cardBrand = charge.cardBrand;
      cardLast4 = charge.cardLast4;
      paidAt = new Date();
    } else if (paymentRef.length < 4) {
      return fail(`Please enter your ${paymentMethod === "EASYPAISA" ? "Easypaisa" : "Bank Transfer"} transaction ID.`);
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.customRequestMessage.create({
        data: {
          customRequestId: cr.id,
          senderRole: "CUSTOMER",
          senderName: user?.name || cr.name,
          body:
            paymentMethod === "CARD"
              ? `Quote approved & paid instantly (${cardBrand} •••• ${cardLast4}, Ref: ${paymentRef}).`
              : `Quote approved & ${paymentMethod} payment submitted (TID: ${paymentRef}).`,
        },
      });
      return tx.customRequest.update({
        where: { id: cr.id },
        data: {
          status: "APPROVED",
          approvedAt: new Date(),
          paymentMethod,
          paymentRef,
          paymentStatus,
          cardBrand,
          cardLast4,
          paidAmount: cr.quotedPrice,
          paidAt,
        },
        include: { messages: { orderBy: { createdAt: "asc" } } },
      });
    });

    if (user && paymentMethod === "CARD" && !savedCard && validatedNewCard && body.saveCard) {
      const fp = makeCardFingerprint(
        user.id,
        validatedNewCard.brand,
        validatedNewCard.last4,
        validatedNewCard.expMonth,
        validatedNewCard.expYear
      );
      const count = await prisma.savedCard.count({ where: { userId: user.id } });
      if (count < 6) {
        await prisma.$transaction(async (tx) => {
          await tx.savedCard.updateMany({ where: { userId: user.id }, data: { isDefault: false } });
          await tx.savedCard.upsert({
            where: { userId_fingerprint: { userId: user.id, fingerprint: fp } },
            update: { holderName: validatedNewCard.holderName, isDefault: true },
            create: { userId: user.id, ...validatedNewCard, fingerprint: fp, isDefault: true },
          });
        }).catch(() => null);
      }
    }

    sendCustomPaidEmail(updated, settings).catch(() => null);
    return ok({ customRequest: updated });
  }

  return fail("Unknown action.");
}

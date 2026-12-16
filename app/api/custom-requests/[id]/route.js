import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import {
  CUSTOM_PAYMENT_STATUSES,
  CUSTOM_STATUSES,
  computeCustomPaymentSplit,
  isSafeMediaUrl,
  validateCustomTransition,
} from "@/lib/store";
import {
  calculateCustomReceiptTotals,
  composeAdminNotesWithReceipt,
  sanitizeCustomReceipt,
  splitAdminNotesAndReceipt,
} from "@/lib/custom-receipt";
import { getStoreSettings } from "@/lib/settings";
import { sendCustomMessageEmail, sendCustomQuoteEmail } from "@/lib/email";

async function getId(ctx) {
  const n = parseInt((await ctx.params).id, 10);
  return Number.isFinite(n) ? n : null;
}

export async function PATCH(request, ctx) {
  const admin = await requireAdmin();
  if (!admin) return fail("Admin access required.", 403);
  const id = await getId(ctx);
  if (!id) return fail("Custom request not found.", 404);

  const existing = await prisma.customRequest.findUnique({ where: { id } });
  if (!existing) return fail("Custom request not found.", 404);

  const body = await readJson(request);
  const settings = await getStoreSettings();

  // Admin posting an inline workshop message to the customer
  if (body.newMessage && String(body.newMessage).trim()) {
    const text = String(body.newMessage).trim().slice(0, 2000);
    const attachmentUrl = body.attachmentUrl && isSafeMediaUrl(body.attachmentUrl) ? String(body.attachmentUrl).trim() : null;
    const message = await prisma.customRequestMessage.create({
      data: {
        customRequestId: id,
        senderRole: "ADMIN",
        senderName: admin.name || settings.storeName,
        body: text,
        attachmentUrl,
      },
    });
    sendCustomMessageEmail(existing, message, settings).catch(() => null);
    return ok({ message });
  }

  const existingParts = splitAdminNotesAndReceipt(existing.adminNotes);
  const data = {};
  let receiptUpdated = false;

  if (body.status !== undefined) {
    if (!CUSTOM_STATUSES.includes(body.status)) return fail("Invalid status.");
    data.status = body.status;
  }

  // Handle customizable Official Receipt & Cost Breakdown (Materials, Machinery/Electricity, Services, City Shipping)
  let nextReceipt = existingParts.receipt;
  if (body.receipt !== undefined) {
    if (body.receipt === null) {
      nextReceipt = null;
      receiptUpdated = true;
    } else {
      const cleaned = sanitizeCustomReceipt(
        {
          ...body.receipt,
          orderSource: body.receipt.orderSource ?? existingParts.receipt?.orderSource ?? "WEBSITE",
          deliveryAddress: body.receipt.deliveryAddress ?? existingParts.receipt?.deliveryAddress ?? "",
        },
        {
          requestNo: existing.requestNo,
          fallbackCity: existing.city,
          dropEmptyRows: true,
        }
      );
      if (!cleaned) return fail("Invalid receipt breakdown data.");
      const totals = calculateCustomReceiptTotals(cleaned);
      if (totals.grandTotal <= 0) {
        return fail("Please add at least one item price or shipping cost so the receipt total is greater than Rs 0.", 400);
      }
      nextReceipt = cleaned;
      receiptUpdated = true;
      data.quotedPrice = totals.grandTotal;
      data.advanceAmount = totals.advanceAmount;
      data.balanceAmount = totals.balanceAmount;
      if (existing.status === "NEW" && body.status === undefined) {
        data.status = "QUOTED";
      }
    }
  } else if (body.quotedPrice !== undefined) {
    const q = body.quotedPrice === "" || body.quotedPrice === null ? null : parseInt(body.quotedPrice, 10);
    if (q !== null && (!Number.isFinite(q) || q < 0)) return fail("Quoted price must be a valid PKR amount.");
    data.quotedPrice = q;
    if (q && q > 0) {
      const split = computeCustomPaymentSplit(q);
      data.advanceAmount = split.advanceAmount;
      data.balanceAmount = split.balanceAmount;
    } else {
      data.advanceAmount = null;
      data.balanceAmount = null;
    }
  }

  if (body.adminNotes !== undefined || receiptUpdated) {
    const nextPlainNotes =
      body.adminNotes !== undefined ? String(body.adminNotes || "").trim() : existingParts.notes;
    data.adminNotes = composeAdminNotesWithReceipt(nextPlainNotes, nextReceipt);
  }
  if (body.proofImage !== undefined) {
    const p = String(body.proofImage || "").trim();
    if (p && !isSafeMediaUrl(p)) return fail("Proof image URL must be a valid upload or HTTPS URL.");
    data.proofImage = p || null;
  }
  if (body.readyImage !== undefined) {
    const r = String(body.readyImage || "").trim();
    if (r && !isSafeMediaUrl(r)) return fail("Finished product image URL must be a valid upload or HTTPS URL.");
    data.readyImage = r || null;
  }
  if (body.paymentStatus !== undefined) {
    if (!CUSTOM_PAYMENT_STATUSES.includes(body.paymentStatus)) return fail("Invalid payment status.");
    data.paymentStatus = body.paymentStatus;
  }
  if (body.courier !== undefined) {
    data.courier = String(body.courier || "").trim() || null;
  }
  if (body.trackingNo !== undefined) {
    data.trackingNo = String(body.trackingNo || "").trim() || null;
  }

  const nextStatus = data.status ?? existing.status;
  const nextPaymentStatus = data.paymentStatus ?? existing.paymentStatus;
  const effectiveQuote = data.quotedPrice !== undefined ? data.quotedPrice : existing.quotedPrice;

  // Enforce mandatory 60% advance before production & mandatory 40% balance before dispatch/completion
  const gateError = validateCustomTransition({ nextStatus, nextPaymentStatus });
  if (gateError) {
    return fail(gateError, 400);
  }

  // Keep milestone amounts and paid timestamps consistent whenever paymentStatus is verified by Admin
  if (body.paymentStatus !== undefined && effectiveQuote && effectiveQuote > 0) {
    const split = computeCustomPaymentSplit(effectiveQuote);
    data.advanceAmount = data.advanceAmount ?? existing.advanceAmount ?? split.advanceAmount;
    data.balanceAmount = data.balanceAmount ?? existing.balanceAmount ?? split.balanceAmount;

    if (body.paymentStatus === "ADVANCE_PAID") {
      if (!existing.advancePaidAt) data.advancePaidAt = new Date();
      data.paidAmount = data.advanceAmount;
    } else if (body.paymentStatus === "PAID") {
      const now = new Date();
      if (!existing.advancePaidAt) data.advancePaidAt = now;
      if (!existing.balancePaidAt) data.balancePaidAt = now;
      if (!existing.paidAt) data.paidAt = now;
      data.paidAmount = effectiveQuote;
    } else if (body.paymentStatus === "UNPAID" || body.paymentStatus === "PENDING_VERIFICATION") {
      data.paidAmount = 0;
    }
  }

  const updated = await prisma.customRequest.update({
    where: { id },
    data,
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });

  if (
    receiptUpdated ||
    body.sendReceiptEmail === true ||
    (data.status && data.status !== existing.status) ||
    (data.paymentStatus && data.paymentStatus !== existing.paymentStatus && ["ADVANCE_PAID", "PAID"].includes(data.paymentStatus)) ||
    (data.quotedPrice !== undefined && data.quotedPrice !== existing.quotedPrice) ||
    (data.proofImage !== undefined && data.proofImage !== existing.proofImage) ||
    (data.readyImage !== undefined && data.readyImage !== existing.readyImage) ||
    (data.trackingNo !== undefined && data.trackingNo !== existing.trackingNo)
  ) {
    sendCustomQuoteEmail(updated, settings).catch(() => null);
  }

  return ok({ request: updated });
}

export async function DELETE(_request, ctx) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const id = await getId(ctx);
  if (!id) return fail("Custom request not found.", 404);
  await prisma.customRequest.delete({ where: { id } }).catch(() => null);
  return ok({ deleted: true });
}

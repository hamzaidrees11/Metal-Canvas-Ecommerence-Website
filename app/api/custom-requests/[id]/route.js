import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import { CUSTOM_STATUSES, isSafeMediaUrl } from "@/lib/store";
import { getStoreSettings } from "@/lib/settings";
import { sendCustomMessageEmail, sendCustomQuoteEmail } from "@/lib/email";

const PAYMENT_STATUSES = ["UNPAID", "PENDING_VERIFICATION", "PAID"];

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

  const data = {};
  if (body.status !== undefined) {
    if (!CUSTOM_STATUSES.includes(body.status)) return fail("Invalid status.");
    data.status = body.status;
  }
  if (body.quotedPrice !== undefined) {
    const q = body.quotedPrice === "" || body.quotedPrice === null ? null : parseInt(body.quotedPrice, 10);
    if (q !== null && (!Number.isFinite(q) || q < 0)) return fail("Quoted price must be a valid PKR amount.");
    data.quotedPrice = q;
  }
  if (body.adminNotes !== undefined) {
    data.adminNotes = String(body.adminNotes || "").trim() || null;
  }
  if (body.proofImage !== undefined) {
    const p = String(body.proofImage || "").trim();
    if (p && !isSafeMediaUrl(p)) return fail("Proof image URL must be a valid upload or HTTPS URL.");
    data.proofImage = p || null;
  }
  if (body.paymentStatus !== undefined) {
    if (!PAYMENT_STATUSES.includes(body.paymentStatus)) return fail("Invalid payment status.");
    data.paymentStatus = body.paymentStatus;
    if (body.paymentStatus === "PAID" && !existing.paidAt) {
      data.paidAt = new Date();
      if (!existing.paidAmount && (data.quotedPrice || existing.quotedPrice)) {
        data.paidAmount = data.quotedPrice || existing.quotedPrice;
      }
    }
  }
  if (body.courier !== undefined) {
    data.courier = String(body.courier || "").trim() || null;
  }
  if (body.trackingNo !== undefined) {
    data.trackingNo = String(body.trackingNo || "").trim() || null;
  }

  const updated = await prisma.customRequest.update({
    where: { id },
    data,
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });

  if (
    (data.status && data.status !== existing.status) ||
    (data.quotedPrice !== undefined && data.quotedPrice !== existing.quotedPrice) ||
    (data.proofImage !== undefined && data.proofImage !== existing.proofImage) ||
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

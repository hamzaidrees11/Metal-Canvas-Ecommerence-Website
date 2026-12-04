import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import { CUSTOM_STATUSES } from "@/lib/store";
import { getStoreSettings } from "@/lib/settings";
import { sendCustomQuoteEmail } from "@/lib/email";

async function getId(ctx) {
  const n = parseInt((await ctx.params).id, 10);
  return Number.isFinite(n) ? n : null;
}

export async function PATCH(request, ctx) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const id = await getId(ctx);
  if (!id) return fail("Custom request not found.", 404);

  const existing = await prisma.customRequest.findUnique({ where: { id } });
  if (!existing) return fail("Custom request not found.", 404);

  const body = await readJson(request);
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

  const updated = await prisma.customRequest.update({ where: { id }, data });

  if (
    (data.status && data.status !== existing.status) ||
    (data.quotedPrice !== undefined && data.quotedPrice !== existing.quotedPrice)
  ) {
    const settings = await getStoreSettings();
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

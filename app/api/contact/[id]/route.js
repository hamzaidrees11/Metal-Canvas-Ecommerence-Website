import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";

async function getId(ctx) {
  const n = parseInt((await ctx.params).id, 10);
  return Number.isFinite(n) ? n : null;
}

export async function PATCH(request, ctx) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const id = await getId(ctx);
  if (!id) return fail("Message not found.", 404);
  const { read } = await readJson(request);
  try {
    const msg = await prisma.contactMessage.update({ where: { id }, data: { read: Boolean(read) } });
    return ok({ message: msg });
  } catch {
    return fail("Message not found.", 404);
  }
}

export async function DELETE(_request, ctx) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const id = await getId(ctx);
  if (!id) return fail("Message not found.", 404);
  await prisma.contactMessage.delete({ where: { id } }).catch(() => null);
  return ok({ deleted: true });
}

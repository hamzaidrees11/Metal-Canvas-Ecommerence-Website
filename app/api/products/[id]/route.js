import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { parseProductInput } from "@/lib/catalog";
import { ok, fail, readJson } from "@/lib/api";

async function getId(ctx) {
  const { id } = await ctx.params;
  const n = parseInt(id, 10);
  return Number.isFinite(n) ? n : null;
}

export async function GET(_request, ctx) {
  const id = await getId(ctx);
  const product = id && (await prisma.product.findUnique({ where: { id }, include: { category: { include: { parent: true } } } }));
  if (!product) return fail("Product not found.", 404);
  if (!product.active && !(await requireAdmin())) return fail("Product not found.", 404);
  return ok({ product });
}

export async function PUT(request, ctx) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const id = await getId(ctx);
  if (!id) return fail("Product not found.", 404);

  const { data, error } = parseProductInput(await readJson(request));
  if (error) return fail(error);

  try {
    const product = await prisma.product.update({ where: { id }, data });
    return ok({ product });
  } catch {
    return fail("Product not found.", 404);
  }
}

export async function DELETE(_request, ctx) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const id = await getId(ctx);
  if (!id) return fail("Product not found.", 404);

  // Products that appear in past orders are archived instead of deleted to keep order history intact.
  const used = await prisma.orderItem.count({ where: { productId: id } });
  if (used > 0) {
    await prisma.product.update({ where: { id }, data: { active: false } });
    return ok({ archived: true });
  }
  await prisma.product.delete({ where: { id } }).catch(() => null);
  return ok({ deleted: true });
}

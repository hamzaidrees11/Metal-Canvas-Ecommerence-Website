import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import { slugify } from "@/lib/store";

async function getId(ctx) {
  const n = parseInt((await ctx.params).id, 10);
  return Number.isFinite(n) ? n : null;
}

export async function PUT(request, ctx) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const id = await getId(ctx);
  if (!id) return fail("Category not found.", 404);

  const { name, description, image } = await readJson(request);
  if (!name?.trim()) return fail("Category name is required.");
  const slug = slugify(name);
  if (!slug) return fail("Invalid category name.");

  const conflict = await prisma.category.findFirst({ where: { slug, NOT: { id } } });
  if (conflict) return fail("Another category with that name already exists.", 409);

  try {
    const category = await prisma.category.update({
      where: { id },
      data: {
        name: name.trim(),
        slug,
        description: description?.trim() || null,
        image: image?.trim() || null,
      },
    });
    return ok({ category });
  } catch {
    return fail("Category not found.", 404);
  }
}

export async function DELETE(_request, ctx) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const id = await getId(ctx);
  if (!id) return fail("Category not found.", 404);

  const productCount = await prisma.product.count({ where: { categoryId: id } });
  if (productCount > 0) {
    return fail(`Cannot delete category: ${productCount} product(s) still belong to it. Reassign them first.`, 409);
  }

  await prisma.category.delete({ where: { id } }).catch(() => null);
  return ok({ deleted: true });
}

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

  const { name, description, image, parentId, sortOrder } = await readJson(request);
  if (!name?.trim()) return fail("Category name is required.");
  const slug = slugify(name);
  if (!slug) return fail("Invalid category name.");

  const conflict = await prisma.category.findFirst({ where: { slug, NOT: { id } } });
  if (conflict) return fail("Another category with that name already exists.", 409);

  let cleanParentId = null;
  if (parentId !== undefined && parentId !== null && parentId !== "") {
    const pid = parseInt(parentId, 10);
    if (!Number.isFinite(pid) || pid === id) return fail("Invalid parent category.");
    const parent = await prisma.category.findUnique({ where: { id: pid } });
    if (!parent) return fail("Parent category not found.");
    if (parent.parentId) return fail("Sub-categories can only be placed under a main category.");
    const hasChildren = await prisma.category.count({ where: { parentId: id } });
    if (hasChildren > 0) return fail("Cannot move a main category that already has sub-categories under another category.");
    cleanParentId = pid;
  }

  const orderNum = Number.isFinite(parseInt(sortOrder, 10)) ? parseInt(sortOrder, 10) : 0;

  try {
    const category = await prisma.category.update({
      where: { id },
      data: {
        name: name.trim(),
        slug,
        description: description?.trim() || null,
        image: image?.trim() || null,
        parentId: cleanParentId,
        sortOrder: orderNum,
      },
    });
    return ok({ category });
  } catch {
    return fail("Category not found.", 404);
  }
}

export async function DELETE(request, ctx) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const id = await getId(ctx);
  if (!id) return fail("Category not found.", 404);

  const existing = await prisma.category.findUnique({
    where: { id },
    include: { _count: { select: { products: true, children: true } } },
  });
  if (!existing) return fail("Category not found.", 404);

  const reassignParam = request.nextUrl.searchParams.get("reassignTo");
  const reassignId = reassignParam ? parseInt(reassignParam, 10) : null;

  if (existing._count.products > 0) {
    if (!reassignId || !Number.isFinite(reassignId) || reassignId === id) {
      return fail(
        `This category has ${existing._count.products} product(s). Choose another category to move them into before deleting.`,
        409
      );
    }
    const target = await prisma.category.findUnique({ where: { id: reassignId } });
    if (!target) return fail("Target category for moving products was not found.", 404);

    await prisma.$transaction(async (tx) => {
      await tx.product.updateMany({ where: { categoryId: id }, data: { categoryId: reassignId } });
      await tx.category.updateMany({ where: { parentId: id }, data: { parentId: null } });
      await tx.category.delete({ where: { id } });
    });
    return ok({ deleted: true, reassignedProducts: existing._count.products });
  }

  await prisma.$transaction(async (tx) => {
    await tx.category.updateMany({ where: { parentId: id }, data: { parentId: null } });
    await tx.category.delete({ where: { id } });
  });
  return ok({ deleted: true });
}

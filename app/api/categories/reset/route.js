import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags, safeRevalidatePath } from "@/lib/cache";
import { ok, fail } from "@/lib/api";

// POST /api/categories/reset -> moves all products into a single "All Products" category and removes old unused categories
export async function POST() {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);

  const result = await prisma.$transaction(async (tx) => {
    const allProductsCat = await tx.category.upsert({
      where: { slug: "all-products" },
      update: {
        name: "All Products",
        parentId: null,
        sortOrder: 0,
      },
      create: {
        name: "All Products",
        slug: "all-products",
        parentId: null,
        sortOrder: 0,
        description: "All Metal Canvas products.",
      },
    });

    await tx.product.updateMany({
      where: { categoryId: { not: allProductsCat.id } },
      data: { categoryId: allProductsCat.id },
    });

    await tx.category.updateMany({
      where: { id: { not: allProductsCat.id }, parentId: { not: null } },
      data: { parentId: null },
    });

    const deleted = await tx.category.deleteMany({
      where: { id: { not: allProductsCat.id } },
    });

    const fresh = await tx.category.findUnique({
      where: { id: allProductsCat.id },
      include: {
        parent: true,
        _count: { select: { products: { where: { active: true } } } },
      },
    });

    return { category: fresh, deletedCount: deleted.count };
  });

  invalidateCacheTags(CACHE_TAGS.CATEGORIES, CACHE_TAGS.PRODUCTS);
  safeRevalidatePath("/", "layout");
  safeRevalidatePath("/shop");
  safeRevalidatePath("/admin/categories");

  return ok(result);
}

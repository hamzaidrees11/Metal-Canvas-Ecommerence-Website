import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { getCategoryTree } from "@/lib/catalog";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache";
import { ok, fail, readJson } from "@/lib/api";
import { isSafeMediaUrl, slugify } from "@/lib/store";

export async function GET() {
  const { roots, all } = await getCategoryTree();
  return ok({ categories: all, tree: roots });
}

export async function POST(request) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const { name, description, image, parentId, sortOrder } = await readJson(request);
  const cleanName = String(name || "").trim();
  if (!cleanName) return fail("Category name is required.");
  const slug = slugify(cleanName);
  if (!slug) return fail("Please include letters or numbers in the category name.");
  if (await prisma.category.findUnique({ where: { slug } })) return fail("That category already exists.", 409);

  const cleanImage = String(image || "").trim();
  if (cleanImage && !isSafeMediaUrl(cleanImage)) {
    return fail("Cover image must be a valid relative path (/images/...) or https:// URL.");
  }

  let cleanParentId = null;
  if (parentId !== undefined && parentId !== null && parentId !== "") {
    const pid = parseInt(parentId, 10);
    if (!Number.isFinite(pid)) return fail("Invalid parent category.");
    const parent = await prisma.category.findUnique({ where: { id: pid } });
    if (!parent) return fail("Parent category not found.");
    if (parent.parentId) return fail("Sub-categories can only be placed under a main category.");
    cleanParentId = pid;
  }

  const orderNum = Number.isFinite(parseInt(sortOrder, 10)) ? parseInt(sortOrder, 10) : 0;

  const category = await prisma.category.create({
    data: {
      name: cleanName,
      slug,
      description: String(description || "").trim() || null,
      image: cleanImage || null,
      parentId: cleanParentId,
      sortOrder: orderNum,
    },
    include: { _count: { select: { products: true } } },
  });

  invalidateCacheTags(CACHE_TAGS.CATEGORIES, CACHE_TAGS.PRODUCTS);
  revalidatePath("/", "layout");
  revalidatePath("/shop");
  revalidatePath("/admin/categories");
  return ok({ category }, 201);
}

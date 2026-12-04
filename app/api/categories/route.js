import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { getCategoryTree } from "@/lib/catalog";
import { ok, fail, readJson } from "@/lib/api";
import { slugify } from "@/lib/store";

export async function GET() {
  const { roots, all } = await getCategoryTree();
  return ok({ categories: all, tree: roots });
}

export async function POST(request) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const { name, description, image, parentId, sortOrder } = await readJson(request);
  if (!name?.trim()) return fail("Category name is required.");
  const slug = slugify(name);
  if (!slug) return fail("Invalid category name.");
  if (await prisma.category.findUnique({ where: { slug } })) return fail("That category already exists.", 409);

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
      name: name.trim(),
      slug,
      description: description?.trim() || null,
      image: image?.trim() || null,
      parentId: cleanParentId,
      sortOrder: orderNum,
    },
  });
  return ok({ category }, 201);
}

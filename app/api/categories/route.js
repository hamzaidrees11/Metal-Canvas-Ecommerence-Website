import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { getCategories } from "@/lib/catalog";
import { ok, fail, readJson } from "@/lib/api";
import { slugify } from "@/lib/store";

export async function GET() {
  return ok({ categories: await getCategories() });
}

export async function POST(request) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const { name, description, image } = await readJson(request);
  if (!name?.trim()) return fail("Category name is required.");
  const slug = slugify(name);
  if (!slug) return fail("Invalid category name.");
  if (await prisma.category.findUnique({ where: { slug } })) return fail("That category already exists.", 409);
  const category = await prisma.category.create({
    data: {
      name: name.trim(),
      slug,
      description: description?.trim() || null,
      image: image?.trim() || null,
    },
  });
  return ok({ category }, 201);
}

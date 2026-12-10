import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { findProductsPaginated, parseProductInput } from "@/lib/catalog";
import { CACHE_TAGS, invalidateCacheTags, safeRevalidatePath } from "@/lib/cache";
import { ok, fail, readJson } from "@/lib/api";
import { slugify } from "@/lib/store";
import { notifyIndexNowSafe } from "@/lib/indexnow";

// GET /api/products?q=&category=&availability=&material=&color=&placement=&room=&size=&sort=&featured=1&minPrice=&maxPrice=&inStock=1&page=1&limit=12
export async function GET(request) {
  const sp = request.nextUrl.searchParams;
  const minPrice = sp.get("minPrice") ? parseInt(sp.get("minPrice"), 10) : undefined;
  const maxPrice = sp.get("maxPrice") ? parseInt(sp.get("maxPrice"), 10) : undefined;
  const result = await findProductsPaginated({
    q: sp.get("q") || undefined,
    category: sp.get("category") || undefined,
    availability: sp.get("availability") || undefined,
    material: sp.get("material") || undefined,
    color: sp.get("color") || undefined,
    placement: sp.get("placement") || undefined,
    room: sp.get("room") || undefined,
    size: sp.get("size") || undefined,
    sort: sp.get("sort") || undefined,
    featured: sp.get("featured") === "1",
    minPrice,
    maxPrice,
    inStock: sp.get("inStock") === "1",
    page: sp.get("page") || 1,
    limit: sp.get("limit") || 48,
  });
  return ok(result);
}

// POST /api/products (admin)
export async function POST(request) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const { data, error } = parseProductInput(await readJson(request));
  if (error) return fail(error);

  let slug = slugify(data.name);
  if (await prisma.product.findUnique({ where: { slug } })) slug = `${slug}-${Date.now().toString(36)}`;

  const product = await prisma.product.create({ data: { ...data, slug } });
  invalidateCacheTags(CACHE_TAGS.PRODUCTS, CACHE_TAGS.CATEGORIES);
  safeRevalidatePath("/");
  safeRevalidatePath("/shop");
  if (product.active) {
    notifyIndexNowSafe(["/", "/shop", "/shop?availability=ready-made", `/product/${encodeURIComponent(product.slug)}`]);
  }
  return ok({ product }, 201);
}

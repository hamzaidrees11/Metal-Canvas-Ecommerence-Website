import "server-only";
import { prisma } from "./prisma";
import { parseProductVariants } from "./store";

const SORTS = {
  newest: { createdAt: "desc" },
  "price-asc": { price: "asc" },
  "price-desc": { price: "desc" },
  name: { name: "asc" },
};

function buildWhere({ q, category, featured, includeInactive, minPrice, maxPrice, inStock } = {}) {
  const where = {};
  if (!includeInactive) where.active = true;
  if (featured) where.featured = true;
  if (category) where.category = { slug: category };
  if (inStock) where.stock = { gt: 0 };
  if (Number.isFinite(minPrice) || Number.isFinite(maxPrice)) {
    where.price = {};
    if (Number.isFinite(minPrice) && minPrice > 0) where.price.gte = minPrice;
    if (Number.isFinite(maxPrice) && maxPrice > 0) where.price.lte = maxPrice;
  }
  if (q) {
    where.OR = [
      { name: { contains: q } },
      { description: { contains: q } },
      { material: { contains: q } },
    ];
  }
  return where;
}

/** Catalog query shared by pages and the public products API. */
export async function findProducts(opts = {}) {
  const where = buildWhere(opts);
  return prisma.product.findMany({
    where,
    include: {
      category: true,
      reviews: { where: { approved: true }, select: { rating: true } },
    },
    orderBy: SORTS[opts.sort] || SORTS.newest,
  });
}

/** Paginated catalog query for Shop page & API. */
export async function findProductsPaginated(opts = {}) {
  const page = Math.max(1, parseInt(opts.page, 10) || 1);
  const limit = Math.min(48, Math.max(1, parseInt(opts.limit, 10) || 12));
  const where = buildWhere(opts);
  const [products, total] = await Promise.all([
    prisma.product.findMany({
      where,
      include: {
        category: true,
        reviews: { where: { approved: true }, select: { rating: true } },
      },
      orderBy: SORTS[opts.sort] || SORTS.newest,
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.product.count({ where }),
  ]);
  return { products, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

export function getCategories() {
  return prisma.category.findMany({
    orderBy: { id: "asc" },
    include: { _count: { select: { products: { where: { active: true } } } } },
  });
}

/** Validates and normalises admin product input. Returns { data } or { error }. */
export function parseProductInput(body) {
  const name = String(body.name || "").trim();
  const description = String(body.description || "").trim();
  const image = String(body.image || "").trim();
  const price = parseInt(body.price, 10);
  const comparePrice = body.comparePrice ? parseInt(body.comparePrice, 10) : null;
  const stock = parseInt(body.stock, 10);
  const categoryId = parseInt(body.categoryId, 10);

  if (!name || !description || !image) return { error: "Name, description and image are required." };
  if (!Number.isFinite(price) || price <= 0) return { error: "Price must be a positive amount in rupees." };
  if (comparePrice !== null && (!Number.isFinite(comparePrice) || comparePrice <= price))
    return { error: "Compare-at price must be higher than the price." };
  if (!Number.isFinite(stock) || stock < 0) return { error: "Stock must be 0 or more." };
  if (!Number.isFinite(categoryId)) return { error: "Please choose a category." };

  const rawImages = Array.isArray(body.images)
    ? body.images
    : typeof body.images === "string"
      ? body.images.split(/\r?\n|,/)
      : [];
  const images = [...new Set(rawImages.map((u) => String(u || "").trim()).filter(Boolean))];

  const variants = parseProductVariants(body.variants);
  const customizable = Boolean(body.customizable);
  const customPrompt = String(body.customPrompt || "").trim() || null;

  return {
    data: {
      name,
      description,
      image,
      images: JSON.stringify(images),
      price,
      comparePrice,
      stock,
      variants: JSON.stringify(variants),
      customizable,
      customPrompt,
      categoryId,
      material: String(body.material || "").trim() || "Mild steel, powder coated",
      size: String(body.size || "").trim() || "24 x 24 in",
      featured: Boolean(body.featured),
      active: body.active === undefined ? true : Boolean(body.active),
    },
  };
}

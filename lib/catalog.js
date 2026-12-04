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
  if (category) {
    // Match either the category itself OR any sub-category whose parent has this slug!
    where.category = {
      OR: [{ slug: category }, { parent: { slug: category } }],
    };
  }
  if (inStock) where.stock = { gt: 0 };
  if (Number.isFinite(minPrice) || Number.isFinite(maxPrice)) {
    where.price = {};
    if (Number.isFinite(minPrice) && minPrice > 0) where.price.gte = minPrice;
    if (Number.isFinite(maxPrice) && maxPrice > 0) where.price.lte = maxPrice;
  }
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
      { material: { contains: q, mode: "insensitive" } },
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
      category: { include: { parent: true } },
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
        category: { include: { parent: true } },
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

/** Flat list of all categories (with parent info & active product count). */
export function getCategories() {
  return prisma.category.findMany({
    orderBy: [{ parentId: "asc" }, { sortOrder: "asc" }, { id: "asc" }],
    include: {
      parent: true,
      _count: { select: { products: { where: { active: true } } } },
    },
  });
}

/** Hierarchical tree: top-level categories (Ready Made, Custom, etc.) each containing sorted children & rolled-up counts. */
export async function getCategoryTree() {
  try {
    const all = await prisma.category.findMany({
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      include: {
        _count: { select: { products: { where: { active: true } } } },
      },
    });

    const byParent = new Map();
    for (const c of all) {
      const key = c.parentId ?? 0;
      if (!byParent.has(key)) byParent.set(key, []);
      byParent.get(key).push(c);
    }

    const roots = (byParent.get(0) || []).map((root) => {
      const children = byParent.get(root.id) || [];
      const totalProducts = root._count.products + children.reduce((sum, ch) => sum + ch._count.products, 0);
      return { ...root, children, totalProducts };
    });

    return { roots, all };
  } catch {
    return { roots: [], all: [] };
  }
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

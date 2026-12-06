import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { prisma } from "./prisma";
import { CACHE_TAGS } from "./cache";
export { parseProductInput } from "./catalog-validation";

const SORTS = {
  newest: { createdAt: "desc" },
  oldest: { createdAt: "asc" },
  "price-asc": { price: "asc" },
  "price-desc": { price: "desc" },
  name: { name: "asc" },
};

// Lean product card projection — omits large markdown `description` & `customPrompt` columns on grid views.
const PRODUCT_CARD_SELECT = {
  id: true,
  slug: true,
  name: true,
  price: true,
  comparePrice: true,
  image: true,
  images: true,
  variants: true,
  stock: true,
  customizable: true,
  allowCod: true,
  featured: true,
  category: {
    select: {
      id: true,
      name: true,
      slug: true,
      parent: { select: { slug: true } },
    },
  },
  reviews: {
    where: { approved: true },
    select: { rating: true },
  },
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

/** Catalog query shared by admin & public helpers. */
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

/** Lean cached catalog for the Home page (featured first, omits heavy markdown descriptions). */
const fetchHomeCatalogCached = unstable_cache(
  async () => {
    const rows = await prisma.product.findMany({
      where: { active: true },
      select: PRODUCT_CARD_SELECT,
      orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
    });
    return rows.map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      price: p.price,
      comparePrice: p.comparePrice,
      image: p.image,
      images: p.images,
      variants: p.variants,
      stock: p.stock,
      customizable: p.customizable,
      allowCod: Boolean(p.allowCod),
      category: p.category
        ? {
            id: p.category.id,
            name: p.category.name,
            slug: p.category.slug,
            parentSlug: p.category.parent?.slug || null,
          }
        : null,
      reviews: Array.isArray(p.reviews) ? p.reviews.map((r) => ({ rating: r.rating })) : [],
    }));
  },
  ["home-catalog-v1"],
  {
    tags: [CACHE_TAGS.PRODUCTS, CACHE_TAGS.CATEGORIES, CACHE_TAGS.REVIEWS],
    revalidate: 60,
  }
);

export const findHomeCatalog = cache(async () => {
  try {
    return await fetchHomeCatalogCached();
  } catch {
    return [];
  }
});

/** Cached top verified reviews for the Home page. */
const fetchHomeReviewsCached = unstable_cache(
  async () =>
    prisma.review.findMany({
      where: { approved: true, rating: { gte: 4 } },
      select: {
        id: true,
        name: true,
        city: true,
        rating: true,
        comment: true,
        product: { select: { name: true, slug: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 3,
    }),
  ["home-reviews-v1"],
  {
    tags: [CACHE_TAGS.REVIEWS, CACHE_TAGS.PRODUCTS],
    revalidate: 120,
  }
);

export const findHomeReviews = cache(async () => {
  try {
    return await fetchHomeReviewsCached();
  } catch {
    return [];
  }
});

/** Cached PDP lookup by slug, deduplicated between generateMetadata() and ProductPage(). */
const fetchProductBySlugCached = unstable_cache(
  async (slug) =>
    prisma.product.findFirst({
      where: { slug, active: true },
      include: {
        category: { include: { parent: true } },
        reviews: {
          where: { approved: true },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            name: true,
            city: true,
            rating: true,
            comment: true,
            verifiedPurchase: true,
            createdAt: true,
          },
        },
      },
    }),
  ["product-by-slug-v1"],
  {
    tags: [CACHE_TAGS.PRODUCTS, CACHE_TAGS.CATEGORIES, CACHE_TAGS.REVIEWS],
    revalidate: 60,
  }
);

export const getProductBySlug = cache(async (slug) => {
  if (!slug) return null;
  return fetchProductBySlugCached(String(slug));
});

/** Cached lean related products for PDP (omits heavy descriptions). */
const fetchRelatedProductsCached = unstable_cache(
  async (categoryId, excludeId) =>
    prisma.product.findMany({
      where: { categoryId, active: true, NOT: { id: excludeId } },
      select: PRODUCT_CARD_SELECT,
      orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
      take: 4,
    }),
  ["related-products-v1"],
  {
    tags: [CACHE_TAGS.PRODUCTS, CACHE_TAGS.CATEGORIES, CACHE_TAGS.REVIEWS],
    revalidate: 120,
  }
);

export const findRelatedProducts = cache(async (categoryId, excludeId) =>
  fetchRelatedProductsCached(Number(categoryId), Number(excludeId))
);

/** Paginated catalog query for public products API (preserves full fields for API consumers). */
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

/** Cached lean query for /shop standard browsing (category/sort/page without ad-hoc text search). */
const fetchShopBrowseCached = unstable_cache(
  async (category, sort, page, limit) => {
    const where = buildWhere({ category: category || undefined });
    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        select: PRODUCT_CARD_SELECT,
        orderBy: SORTS[sort] || SORTS.newest,
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.product.count({ where }),
    ]);
    return { products, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  },
  ["shop-browse-v1"],
  {
    tags: [CACHE_TAGS.PRODUCTS, CACHE_TAGS.CATEGORIES, CACHE_TAGS.REVIEWS],
    revalidate: 60,
  }
);

/** Lean paginated query for the Shop page — caches common browse views and skips heavy descriptions. */
export async function findShopProductsPaginated(opts = {}) {
  const page = Math.max(1, parseInt(opts.page, 10) || 1);
  const limit = Math.min(48, Math.max(1, parseInt(opts.limit, 10) || 12));
  const sort = opts.sort || "newest";
  const category = opts.category || "";
  const isDefaultBrowse =
    !opts.q &&
    !opts.inStock &&
    !Number.isFinite(opts.minPrice) &&
    !Number.isFinite(opts.maxPrice) &&
    !opts.includeInactive;

  if (isDefaultBrowse) {
    return fetchShopBrowseCached(category, sort, page, limit);
  }

  const where = buildWhere(opts);
  const [products, total] = await Promise.all([
    prisma.product.findMany({
      where,
      select: PRODUCT_CARD_SELECT,
      orderBy: SORTS[sort] || SORTS.newest,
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

const fetchCategoryTreeCached = unstable_cache(
  async () => {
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
  },
  ["category-tree-v1"],
  {
    tags: [CACHE_TAGS.CATEGORIES, CACHE_TAGS.PRODUCTS],
    revalidate: 120,
  }
);

/** Hierarchical tree cached across requests and deduplicated within each render pass. */
export const getCategoryTree = cache(async () => {
  try {
    return await fetchCategoryTreeCached();
  } catch {
    return { roots: [], all: [] };
  }
});

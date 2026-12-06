import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { prisma } from "./prisma";
import { CACHE_TAGS } from "./cache";
import { filterActiveCategoryTree, filterCatalogProducts, scoreSmartSearch } from "./catalog-taxonomy";
import { resolveProductPricing } from "./store";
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
  material: true,
  size: true,
  availability: true,
  materials: true,
  colors: true,
  placement: true,
  rooms: true,
  sizeBucket: true,
  searchKeywords: true,
  variants: true,
  stock: true,
  customizable: true,
  allowCod: true,
  featured: true,
  createdAt: true,
  category: {
    select: {
      id: true,
      name: true,
      slug: true,
      parent: { select: { id: true, name: true, slug: true } },
    },
  },
  reviews: {
    where: { approved: true },
    select: { rating: true },
  },
};

function serializeCardProduct(p) {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    price: p.price,
    comparePrice: p.comparePrice,
    image: p.image,
    images: p.images,
    material: p.material,
    size: p.size,
    availability: p.availability || "ready-made",
    materials: p.materials || "[]",
    colors: p.colors || "[]",
    placement: p.placement || "[]",
    rooms: p.rooms || "[]",
    sizeBucket: p.sizeBucket || "Medium",
    variants: p.variants,
    stock: p.stock,
    customizable: p.customizable,
    allowCod: Boolean(p.allowCod),
    featured: Boolean(p.featured),
    category: p.category
      ? {
          id: p.category.id,
          name: p.category.name,
          slug: p.category.slug,
          parentId: p.category.parent?.id || null,
          parentName: p.category.parent?.name || null,
          parentSlug: p.category.parent?.slug || null,
          parent: p.category.parent || null,
        }
      : null,
    reviews: Array.isArray(p.reviews) ? p.reviews.map((r) => ({ rating: r.rating })) : [],
  };
}

function buildWhere({ q, category, featured, includeInactive, minPrice, maxPrice, inStock } = {}) {
  const where = {};
  if (!includeInactive) where.active = true;
  if (featured) where.featured = true;
  if (category === "ready-made") {
    where.availability = "ready-made";
    where.stock = { gt: 0 };
  } else if (category) {
    const resolvedCat = category === "custom" ? "custom-fabrication" : category;
    where.category = {
      OR: [{ slug: resolvedCat }, { parent: { slug: resolvedCat } }],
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
      { materials: { contains: q, mode: "insensitive" } },
      { colors: { contains: q, mode: "insensitive" } },
      { placement: { contains: q, mode: "insensitive" } },
      { rooms: { contains: q, mode: "insensitive" } },
      { searchKeywords: { contains: q, mode: "insensitive" } },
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

/**
 * Cached full active catalog index (includes description snippet & hidden searchKeywords
 * strictly server-side for instant multi-faceted filtering and smart search scoring).
 */
const fetchActiveCatalogIndexCached = unstable_cache(
  async () => {
    const rows = await prisma.product.findMany({
      where: { active: true },
      select: {
        ...PRODUCT_CARD_SELECT,
        description: true,
      },
      orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
    });
    return rows.map((p) => ({
      ...serializeCardProduct(p),
      description: p.description || "",
      searchKeywords: p.searchKeywords || "[]",
      createdAt: p.createdAt ? new Date(p.createdAt).toISOString() : null,
    }));
  },
  ["active-catalog-index-v2"],
  {
    tags: [CACHE_TAGS.PRODUCTS, CACHE_TAGS.CATEGORIES, CACHE_TAGS.REVIEWS],
    revalidate: 60,
  }
);

export const getActiveCatalogIndex = cache(async () => {
  try {
    return await fetchActiveCatalogIndexCached();
  } catch {
    return [];
  }
});

/** Lean cached catalog for the Home page (strips heavy descriptions & hidden keywords before client serialization). */
export const findHomeCatalog = cache(async () => {
  const all = await getActiveCatalogIndex();
  return all.map((item) => {
    const { description: _d, searchKeywords: _kw, ...publicCard } = item;
    void _d;
    void _kw;
    return publicCard;
  });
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
  ["product-by-slug-v2"],
  {
    tags: [CACHE_TAGS.PRODUCTS, CACHE_TAGS.CATEGORIES, CACHE_TAGS.REVIEWS],
    revalidate: 60,
  }
);

export const getProductBySlug = cache(async (slug) => {
  if (!slug) return null;
  return fetchProductBySlugCached(String(slug));
});

/**
 * Smart "Complete the Look / Related Products" loader:
 * 1. Prioritizes products in the same sub-category
 * 2. Falls back to same parent category
 * 3. Falls back to complementary active ready-made products so even a 2-product catalog stays connected!
 */
export const findRelatedProducts = cache(async (categoryId, excludeId, parentCategoryId = null) => {
  const all = await getActiveCatalogIndex();
  const excluded = Number(excludeId);
  const catId = Number(categoryId);
  const parentId = parentCategoryId ? Number(parentCategoryId) : null;

  const candidates = all.filter((p) => p.id !== excluded);
  const scored = candidates.map((p) => {
    let tier = 0;
    if (p.category?.id === catId) tier = 3;
    else if (parentId && p.category?.parentId === parentId) tier = 2;
    else if (p.availability === "ready-made") tier = 1;
    return { p, tier };
  });

  scored.sort((a, b) => b.tier - a.tier || (b.p.featured ? 1 : 0) - (a.p.featured ? 1 : 0));

  return scored.slice(0, 4).map(({ p }) => {
    const { description: _d, searchKeywords: _kw, ...publicCard } = p;
    void _d;
    void _kw;
    return publicCard;
  });
});

/**
 * Multi-faceted, paginated catalog query for /shop & /api/products.
 * Runs over the cached active catalog index in memory (<2ms), returning filtered items,
 * normalized filter state, and dynamic facet counts (only options with count > 0).
 */
export async function findShopCatalogWithFacets(opts = {}) {
  const page = Math.max(1, parseInt(opts.page, 10) || 1);
  const limit = Math.min(48, Math.max(1, parseInt(opts.limit, 10) || 12));
  const allActive = await getActiveCatalogIndex();

  const { products: matched, filters, facets } = filterCatalogProducts(allActive, opts);
  const total = matched.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const slice = matched.slice((safePage - 1) * limit, safePage * limit).map((item) => {
    // Never leak hidden searchKeywords or massive description payloads to grid cards
    const { description: _d, searchKeywords: _kw, ...publicCard } = item;
    void _d;
    void _kw;
    return publicCard;
  });

  return {
    products: slice,
    total,
    page: safePage,
    limit,
    totalPages,
    filters,
    facets,
  };
}

/** Backwards-compatible alias for /shop callers. */
export async function findShopProductsPaginated(opts = {}) {
  return findShopCatalogWithFacets(opts);
}

/** Paginated catalog query for public products API (supports both legacy & new multi-facet filters). */
export async function findProductsPaginated(opts = {}) {
  const hasRichFacets = Boolean(
    opts.availability || opts.material || opts.color || opts.placement || opts.room || opts.size || opts.q
  );
  if (hasRichFacets && !opts.includeInactive && !opts.featured) {
    const res = await findShopCatalogWithFacets(opts);
    return {
      products: res.products,
      total: res.total,
      page: res.page,
      limit: res.limit,
      totalPages: res.totalPages,
      facets: res.facets,
    };
  }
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

/** Instant Smart Search suggestions for header / shop search bar autocomplete. */
export async function searchCatalogSuggestions(rawQuery, limit = 6) {
  const q = String(rawQuery || "").trim();
  const [allActive, { activeRoots }] = await Promise.all([getActiveCatalogIndex(), getCategoryTree()]);

  if (!q) {
    return {
      query: "",
      products: allActive.slice(0, limit).map((p) => {
        const pricing = resolveProductPricing(p);
        return {
          id: p.id,
          slug: p.slug,
          name: p.name,
          image: p.image,
          price: pricing.price,
          originalPrice: pricing.originalPrice,
          onSale: pricing.onSale,
          availability: p.availability,
          stock: p.stock,
          categoryName: p.category?.name || "",
          parentCategoryName: p.category?.parentName || "",
        };
      }),
      categories: activeRoots.slice(0, 6).map((r) => ({
        name: r.name,
        slug: r.slug,
        count: r.totalProducts,
      })),
    };
  }

  const scoredProducts = allActive
    .map((p) => ({ p, score: scoreSmartSearch(p, q) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ p }) => {
      const pricing = resolveProductPricing(p);
      return {
        id: p.id,
        slug: p.slug,
        name: p.name,
        image: p.image,
        price: pricing.price,
        originalPrice: pricing.originalPrice,
        onSale: pricing.onSale,
        availability: p.availability,
        stock: p.stock,
        categoryName: p.category?.name || "",
        parentCategoryName: p.category?.parentName || "",
      };
    });

  const ql = q.toLowerCase();
  const matchedCategories = [];
  for (const r of activeRoots) {
    if (r.name.toLowerCase().includes(ql) || r.slug.includes(ql)) {
      matchedCategories.push({ name: r.name, slug: r.slug, count: r.totalProducts });
    }
    for (const ch of r.children || []) {
      if (ch.name.toLowerCase().includes(ql) || ch.slug.includes(ql)) {
        matchedCategories.push({
          name: `${r.name} › ${ch.name}`,
          slug: ch.slug,
          count: ch._count?.products ?? 0,
        });
      }
    }
  }

  return {
    query: q,
    products: scoredProducts,
    categories: matchedCategories.slice(0, 5),
  };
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

    const activeRoots = filterActiveCategoryTree(roots);
    return { roots, activeRoots, all };
  },
  ["category-tree-v2"],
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
    return { roots: [], activeRoots: [], all: [] };
  }
});

// Idempotent Master 8-Category Taxonomy & Live Product Non-Destructive Enrichment.
// Runs automatically during Heroku Release Phase (and safely in unit tests with mock Prisma).
// Preserves all existing product photos, prices, comparePrice, stock, allowCod, descriptions, and variants!

import { MASTER_CATEGORY_TREE, parseStringList } from "./catalog-taxonomy.js";

const LEGACY_FLAT_SLUGS = new Set(["ready-made", "custom", "decorative-shelves", "stands-decor"]);

const LIVE_PRODUCT_ENRICHMENT_RULES = [
  {
    match: (p) => /corner/i.test(`${p.slug} ${p.name}`) && /shelf|shelves/i.test(`${p.slug} ${p.name}`),
    targetSubCategorySlug: "corner-shelves",
    defaults: {
      availability: "ready-made",
      materials: ["Mild Steel (MS)", "Metal + Wood"],
      colors: ["Matte Black", "Brushed Gold", "Ivory White"],
      placement: ["Wall-Mounted"],
      rooms: ["Living Room", "Bedroom", "Home Office & Study", "Entryway", "Kitchen"],
      sizeBucket: "Compact",
      searchKeywords: [
        "corner shelf",
        "kona shelf",
        "wall stand",
        "floating shelf",
        "deewar shelf",
        "corner rack",
        "wood and metal shelf",
        "loha shelf",
        "steel shelf",
        "book holder",
        "plant wall shelf",
        "geometric corner shelf",
      ],
    },
  },
  {
    match: (p) =>
      /tubular|asymmetrical|4-tier|display\s*rack|shelving\s*unit/i.test(`${p.slug} ${p.name}`),
    targetSubCategorySlug: "display-racks",
    defaults: {
      availability: "ready-made",
      materials: ["Mild Steel (MS)"],
      colors: ["Coral Red", "Ivory White", "Matte Black", "Olive Green"],
      placement: ["Freestanding"],
      rooms: ["Living Room", "Bedroom", "Home Office & Study", "Commercial"],
      sizeBucket: "Large",
      searchKeywords: [
        "display rack",
        "metal rack",
        "loha rack",
        "bookshelf",
        "steel shelf",
        "4 tier rack",
        "storage stand",
        "asymmetrical shelf",
        "standing shelf",
        "plant stand rack",
        "room organizer",
        "tubular metal shelf",
        "coral red shelf",
      ],
    },
  },
];

/**
 * Ensures all 8 Master Categories + 30 Sub-Categories exist in PostgreSQL, enriches matching
 * live products non-destructively (moving them out of legacy flat categories into their
 * proper sub-categories and filling empty facet/keyword fields), and removes empty legacy
 * `ready-made` / `custom` placeholder categories if no products remain attached.
 */
export async function syncMasterTaxonomyAndLiveProducts(prisma) {
  const categoryBySlug = new Map();
  let categoriesUpserted = 0;

  // 1. Upsert all 8 Main Categories + 30 Sub-Categories cleanly
  for (const main of MASTER_CATEGORY_TREE) {
    const savedMain = await prisma.category.upsert({
      where: { slug: main.slug },
      update: {
        name: main.name,
        description: main.description,
        sortOrder: main.sortOrder,
        parentId: null,
      },
      create: {
        name: main.name,
        slug: main.slug,
        description: main.description,
        image: main.image,
        sortOrder: main.sortOrder,
        parentId: null,
      },
    });
    categoryBySlug.set(main.slug, savedMain);
    categoriesUpserted += 1;

    for (const sub of main.subCategories || []) {
      const savedSub = await prisma.category.upsert({
        where: { slug: sub.slug },
        update: {
          name: sub.name,
          description: sub.description,
          sortOrder: sub.sortOrder,
          parentId: savedMain.id,
        },
        create: {
          name: sub.name,
          slug: sub.slug,
          description: sub.description,
          image: sub.image,
          sortOrder: sub.sortOrder,
          parentId: savedMain.id,
        },
      });
      categoryBySlug.set(sub.slug, savedSub);
      categoriesUpserted += 1;
    }
  }

  // 2. Non-destructively assign & enrich existing live products
  const products = await prisma.product.findMany({
    include: { category: { select: { id: true, slug: true } } },
  });

  let productsEnriched = 0;
  for (const p of products) {
    const rule = LIVE_PRODUCT_ENRICHMENT_RULES.find((r) => r.match(p));
    if (!rule) continue;

    const patch = {};
    const targetCat = categoryBySlug.get(rule.targetSubCategorySlug);
    const currentSlug = p.category?.slug || "";

    // Reassign category ONLY if product is still inside a legacy flat category
    if (targetCat && LEGACY_FLAT_SLUGS.has(currentSlug) && p.categoryId !== targetCat.id) {
      patch.categoryId = targetCat.id;
    }

    // Fill structured facet/keyword fields ONLY when currently empty/default (never overwrite admin edits!)
    if (!p.availability) patch.availability = rule.defaults.availability;
    if (parseStringList(p.materials).length === 0) patch.materials = JSON.stringify(rule.defaults.materials);
    if (parseStringList(p.colors).length === 0) patch.colors = JSON.stringify(rule.defaults.colors);
    if (parseStringList(p.placement).length === 0) patch.placement = JSON.stringify(rule.defaults.placement);
    if (parseStringList(p.rooms).length === 0) patch.rooms = JSON.stringify(rule.defaults.rooms);
    if (!p.sizeBucket || (p.sizeBucket === "Medium" && rule.defaults.sizeBucket !== "Medium" && parseStringList(p.searchKeywords).length === 0)) {
      patch.sizeBucket = rule.defaults.sizeBucket;
    }
    if (parseStringList(p.searchKeywords).length === 0) {
      patch.searchKeywords = JSON.stringify(rule.defaults.searchKeywords);
    }

    if (Object.keys(patch).length > 0) {
      await prisma.product.update({ where: { id: p.id }, data: patch });
      productsEnriched += 1;
    }
  }

  // 3. Clean up empty legacy root categories ("ready-made", "custom") ONLY if 0 products & 0 children remain
  let legacyRemoved = 0;
  for (const legacySlug of ["ready-made", "custom"]) {
    const legacy = await prisma.category.findUnique({
      where: { slug: legacySlug },
      include: { _count: { select: { products: true, children: true } } },
    });
    if (legacy && legacy._count.products === 0 && legacy._count.children === 0) {
      await prisma.category.delete({ where: { id: legacy.id } });
      legacyRemoved += 1;
    }
  }

  return { categoriesUpserted, productsEnriched, legacyRemoved };
}

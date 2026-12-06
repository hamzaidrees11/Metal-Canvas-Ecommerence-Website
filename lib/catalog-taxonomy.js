// Pure, client-and-server-safe 3-Layer Catalog Taxonomy, Multi-Faceted Filtering,
// Dynamic Visibility, Color Swatches, and Smart Search engine for Metal Canvas.
// Zero database or server-only imports so it is shared by Server Components,
// Client Components, API routes, Prisma release sync, and offline unit tests.

import { parseProductVariants } from "./store.js";

/**
 * Layer 1: Master 8-Category & Sub-Category Taxonomy.
 * Stored in PostgreSQL so future products plug right into any category with zero restructuring.
 * Storefront UI dynamically renders ONLY categories & sub-categories with activeProductCount > 0
 * (except Custom Fabrication / Custom Order which always stays accessible as a CTA).
 */
export const MASTER_CATEGORY_TREE = [
  {
    name: "Wall Decor & Shelves",
    slug: "wall-decor-shelves",
    description: "Floating wall shelves, corner shelves, laser-cut metal wall art, and entry key & coat hooks.",
    image: "/images/metal_shelf.jpg",
    sortOrder: 1,
    subCategories: [
      {
        name: "Corner Shelves",
        slug: "corner-shelves",
        description: "Space-saving geometric metal and wood corner wall shelves for living rooms, bedrooms, and studies.",
        image: "/images/metal_shelf.jpg",
        sortOrder: 1,
      },
      {
        name: "Floating Shelves",
        slug: "floating-shelves",
        description: "Heavy-duty mild steel and solid wood floating wall shelves with concealed brackets.",
        image: "/images/metal_shelf.jpg",
        sortOrder: 2,
      },
      {
        name: "Metal Wall Art",
        slug: "metal-wall-art",
        description: "Precision laser-cut geometric wall sculptures, botanical silhouettes, and Islamic calligraphy.",
        image: "/images/calligraphy_gold.jpg",
        sortOrder: 3,
      },
      {
        name: "Key & Coat Hooks",
        slug: "key-coat-hooks",
        description: "Minimalist steel wall-mounted key holders, coat racks, and entryway organizers.",
        image: "/images/name_plate.jpg",
        sortOrder: 4,
      },
    ],
  },
  {
    name: "Shelving & Storage Racks",
    slug: "shelving-storage-racks",
    description: "Freestanding metal display racks, bookshelves, kitchen & pantry racks, and shoe organizers.",
    image: "/images/console_stand.jpg",
    sortOrder: 2,
    subCategories: [
      {
        name: "Display Racks",
        slug: "display-racks",
        description: "Architectural multi-tier freestanding steel display racks for decor, plants, books, and studios.",
        image: "/images/console_stand.jpg",
        sortOrder: 1,
      },
      {
        name: "Bookshelves",
        slug: "bookshelves",
        description: "Tall steel-frame and wood-deck bookshelves built for heavy book collections and modern rooms.",
        image: "/images/metal_shelf.jpg",
        sortOrder: 2,
      },
      {
        name: "Kitchen & Pantry Racks",
        slug: "kitchen-pantry-racks",
        description: "Rust-resistant powder-coated metal racks for kitchen appliances, spices, and pantry storage.",
        image: "/images/console_stand.jpg",
        sortOrder: 3,
      },
      {
        name: "Shoe Racks",
        slug: "shoe-racks",
        description: "Slim, durable steel shoe storage racks and entryway benches.",
        image: "/images/console_stand.jpg",
        sortOrder: 4,
      },
    ],
  },
  {
    name: "Metal Furniture",
    slug: "metal-furniture",
    description: "Hand-welded steel coffee tables, console tables, study desks, stools, and modern bed frames.",
    image: "/images/console_stand.jpg",
    sortOrder: 3,
    subCategories: [
      {
        name: "Coffee & Side Tables",
        slug: "coffee-side-tables",
        description: "Designer steel-frame coffee tables and nesting side tables with wood, glass, or marble tops.",
        image: "/images/console_stand.jpg",
        sortOrder: 1,
      },
      {
        name: "Console Tables",
        slug: "console-tables",
        description: "Sleek entryway and hallway metal console tables crafted to order and ready to ship.",
        image: "/images/console_stand.jpg",
        sortOrder: 2,
      },
      {
        name: "Study & Office Desks",
        slug: "study-office-desks",
        description: "Sturdy welded mild-steel work desks and computer tables for home offices and studios.",
        image: "/images/console_stand.jpg",
        sortOrder: 3,
      },
      {
        name: "Chairs & Stools",
        slug: "chairs-stools",
        description: "Industrial and minimalist metal bar stools, accent chairs, and counter seating.",
        image: "/images/tabletop_decor.jpg",
        sortOrder: 4,
      },
      {
        name: "Bed Frames",
        slug: "bed-frames",
        description: "Heavy-gauge powder-coated steel bed frames with clean geometric headboards.",
        image: "/images/custom_craft.jpg",
        sortOrder: 5,
      },
    ],
  },
  {
    name: "Showpieces & Tabletop Decor",
    slug: "showpieces-tabletop-decor",
    description: "Sculptural metal planters, candle holders, modern lamp frames, and geometric tabletop art.",
    image: "/images/tabletop_decor.jpg",
    sortOrder: 4,
    subCategories: [
      {
        name: "Planters & Plant Stands",
        slug: "planters-plant-stands",
        description: "Tiered indoor metal plant stands and modern powder-coated planter pots.",
        image: "/images/tabletop_decor.jpg",
        sortOrder: 1,
      },
      {
        name: "Candle Holders",
        slug: "candle-holders",
        description: "Minimalist forged metal candle stands and centerpiece accents.",
        image: "/images/tabletop_decor.jpg",
        sortOrder: 2,
      },
      {
        name: "Lamp Frames",
        slug: "lamp-frames",
        description: "Architectural steel floor and table lamp frames.",
        image: "/images/tabletop_decor.jpg",
        sortOrder: 3,
      },
      {
        name: "Geometric Sculptures",
        slug: "geometric-sculptures",
        description: "Hand-finished metal sculptures, decorative clocks, and tabletop showpieces.",
        image: "/images/tree_of_life.jpg",
        sortOrder: 4,
      },
    ],
  },
  {
    name: "Outdoor, Garden & BBQ",
    slug: "outdoor-garden-bbq",
    description: "Weatherproof galvanised steel BBQ grills, patio furniture, garden benches, and swings.",
    image: "/images/custom_craft.jpg",
    sortOrder: 5,
    subCategories: [
      {
        name: "BBQ Grills & Stands",
        slug: "bbq-grills-stands",
        description: "Heavy-duty charcoal BBQ grills, smoker stands, and outdoor cooking stations.",
        image: "/images/custom_craft.jpg",
        sortOrder: 1,
      },
      {
        name: "Patio Furniture",
        slug: "patio-furniture",
        description: "Rust-protected outdoor metal tables and lounge seating for terraces and lawns.",
        image: "/images/custom_craft.jpg",
        sortOrder: 2,
      },
      {
        name: "Garden Benches",
        slug: "garden-benches",
        description: "Steel and treated hardwood outdoor benches built for Pakistani weather.",
        image: "/images/custom_craft.jpg",
        sortOrder: 3,
      },
      {
        name: "Swings",
        slug: "swings",
        description: "Heavy-gauge steel porch and garden swings with weather-resistant powder coat.",
        image: "/images/custom_craft.jpg",
        sortOrder: 4,
      },
    ],
  },
  {
    name: "Architectural & Home Fixtures",
    slug: "architectural-home-fixtures",
    description: "Laser-cut jali room partitions, modern gates & grills, stair railings, and architectural hardware.",
    image: "/images/partition_screen.jpg",
    sortOrder: 6,
    subCategories: [
      {
        name: "Room Partitions",
        slug: "room-partitions",
        description: "CNC laser-cut geometric jali dividers and privacy screens for homes and offices.",
        image: "/images/partition_screen.jpg",
        sortOrder: 1,
      },
      {
        name: "Gates & Grills",
        slug: "gates-grills",
        description: "Custom laser-cut main gates, balcony grills, and security window screens.",
        image: "/images/partition_screen.jpg",
        sortOrder: 2,
      },
      {
        name: "Stair Railings",
        slug: "stair-railings",
        description: "Modern architectural steel staircase railings and balustrades.",
        image: "/images/partition_screen.jpg",
        sortOrder: 3,
      },
      {
        name: "Door Handles & Brackets",
        slug: "door-handles-brackets",
        description: "Heavy-duty custom steel pull handles, shelf brackets, and house name plates.",
        image: "/images/name_plate.jpg",
        sortOrder: 4,
      },
    ],
  },
  {
    name: "Commercial & Industrial",
    slug: "commercial-industrial",
    description: "Retail shop display stands, cafe furniture, heavy-duty warehouse racks, and signage frames.",
    image: "/images/custom_craft.jpg",
    sortOrder: 7,
    subCategories: [
      {
        name: "Shop Display Stands",
        slug: "shop-display-stands",
        description: "Boutique garment racks, retail shelving displays, and showroom gondolas.",
        image: "/images/console_stand.jpg",
        sortOrder: 1,
      },
      {
        name: "Cafe Furniture",
        slug: "cafe-furniture",
        description: "Commercial steel cafe tables, bar counters, and durable restaurant seating.",
        image: "/images/console_stand.jpg",
        sortOrder: 2,
      },
      {
        name: "Heavy Warehouse Racks",
        slug: "heavy-warehouse-racks",
        description: "High-load industrial mild-steel storage racking built to specification.",
        image: "/images/custom_craft.jpg",
        sortOrder: 3,
      },
      {
        name: "Signage Frames",
        slug: "signage-frames",
        description: "Weatherproof steel business signage frames, backlit logos, and freestanding A-boards.",
        image: "/images/name_plate.jpg",
        sortOrder: 4,
      },
    ],
  },
  {
    name: "Custom Fabrication",
    slug: "custom-fabrication",
    description: "100% bespoke metal fabrication built to your exact room measurements, sketch, or reference photo.",
    image: "/images/custom_craft.jpg",
    sortOrder: 8,
    alwaysVisibleAsCta: true,
    subCategories: [
      {
        name: "Made-to-Order",
        slug: "made-to-order",
        description: "Customizable metalwork fabricated to your dimensions and preferred powder-coat finish.",
        image: "/images/custom_craft.jpg",
        sortOrder: 1,
      },
      {
        name: "Upload Your Design",
        slug: "upload-your-design",
        description: "Share a Pinterest photo, hand sketch, or architectural drawing for a free 24-hour PKR quote.",
        image: "/images/custom_craft.jpg",
        sortOrder: 2,
      },
    ],
  },
];

/**
 * Layer 2: Multi-Faceted Filter Configuration.
 */
export const AVAILABILITY_OPTIONS = [
  { value: "ready-made", label: "Ready-Made (In Stock)" },
  { value: "made-to-order", label: "Made-to-Order" },
];

export const MATERIAL_OPTIONS = [
  "Mild Steel (MS)",
  "Stainless Steel (SS)",
  "Metal + Wood",
  "Metal + Glass / Marble",
];

export const COLOR_OPTIONS = [
  { value: "Matte Black", hex: "#1e1d1b" },
  { value: "Coral Red", hex: "#d45d54" },
  { value: "Ivory White", hex: "#f3efe6" },
  { value: "Olive Green", hex: "#5a6b4c" },
  { value: "Brushed Gold", hex: "#c79e47" },
  { value: "Custom Color", hex: "conic-gradient(from 0deg, #1e1d1b, #c79e47, #d45d54, #5a6b4c, #f3efe6, #1e1d1b)" },
];

export const PLACEMENT_OPTIONS = [
  "Wall-Mounted",
  "Freestanding",
  "Tabletop",
  "Outdoor",
];

export const ROOM_OPTIONS = [
  "Living Room",
  "Bedroom",
  "Home Office & Study",
  "Entryway",
  "Kitchen",
  "Garden / Patio",
  "Commercial",
];

export const SIZE_BUCKET_OPTIONS = ["Compact", "Medium", "Large"];

/** Safely parses a JSON array string, JS array, or comma/newline-delimited string into deduplicated clean strings. */
export function parseStringList(raw) {
  if (Array.isArray(raw)) {
    return [...new Set(raw.map((x) => String(x || "").trim()).filter(Boolean))];
  }
  if (typeof raw !== "string") return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return [...new Set(parsed.map((x) => String(x || "").trim()).filter(Boolean))];
      }
    } catch {}
  }
  return [...new Set(trimmed.split(/[\n,]+/).map((x) => x.trim()).filter(Boolean))];
}

/** Normalizes any color / finish label (including Admin variant labels) to a canonical color filter value. */
export function normalizeColorName(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return null;
  if (s.includes("black") || s.includes("charcoal") || s.includes("obsidian")) return "Matte Black";
  if (s.includes("coral") || s.includes("red") || s.includes("pink") || s.includes("terracotta") || s.includes("rust")) return "Coral Red";
  if (s.includes("white") || s.includes("ivory") || s.includes("cream") || s.includes("off-white")) return "Ivory White";
  if (s.includes("olive") || s.includes("green") || s.includes("sage") || s.includes("emerald")) return "Olive Green";
  if (s.includes("gold") || s.includes("brass") || s.includes("champagne") || s.includes("bronze") || s.includes("copper")) return "Brushed Gold";
  if (s.includes("custom")) return "Custom Color";
  return null;
}

/** Returns a CSS color or gradient for a swatch dot from a canonical color or raw finish name. */
export function getColorHex(raw) {
  const canonical = normalizeColorName(raw);
  if (canonical) {
    const found = COLOR_OPTIONS.find((c) => c.value === canonical);
    if (found) return found.hex;
  }
  const s = String(raw || "").toLowerCase();
  if (s.includes("walnut") || s.includes("wood") || s.includes("oak") || s.includes("brown")) return "#6e4b30";
  if (s.includes("silver") || s.includes("chrome") || s.includes("steel") || s.includes("grey") || s.includes("gray")) return "#9aa0a6";
  if (s.includes("blue") || s.includes("navy")) return "#2f4b6e";
  return "#8f8578";
}

/** Resolves availability ("ready-made" | "made-to-order") for a product or specific variant. */
export function resolveProductAvailability(product) {
  const raw = String(product?.availability || "").trim().toLowerCase();
  if (raw === "made-to-order" || raw === "custom") return "made-to-order";
  if (raw === "ready-made") return "ready-made";
  if (product?.category?.slug === "custom" || product?.category?.slug === "custom-fabrication" || product?.category?.parentSlug === "custom-fabrication") {
    return "made-to-order";
  }
  return "ready-made";
}

export function resolveVariantAvailability(variant, product) {
  const raw = String(variant?.availability || "").trim().toLowerCase();
  if (raw === "made-to-order") return "made-to-order";
  if (raw === "ready-made") return "ready-made";
  if (resolveProductAvailability(product) === "made-to-order") return "made-to-order";
  return Number(variant?.stock ?? 0) > 0 ? "ready-made" : "made-to-order";
}

/**
 * Extracts normalized multi-facet attributes for any product, preferring explicit DB fields
 * and gracefully inferring defaults from `material`, `size`, `variants`, and `category`
 * so legacy or partially-tagged products still participate cleanly in filters & search.
 */
export function extractProductFacets(product) {
  const availability = resolveProductAvailability(product);
  const variants = parseProductVariants(product?.variants);

  // Materials
  let materials = parseStringList(product?.materials);
  if (materials.length === 0) {
    const matStr = String(product?.material || "").toLowerCase();
    const inferred = [];
    if (matStr.includes("stainless") || /\bss\b/.test(matStr)) inferred.push("Stainless Steel (SS)");
    if (matStr.includes("mild") || matStr.includes("steel") || matStr.includes("iron") || matStr.includes("metal")) {
      inferred.push("Mild Steel (MS)");
    }
    if (matStr.includes("wood") || matStr.includes("walnut") || matStr.includes("oak") || matStr.includes("timber") || String(product?.name || "").toLowerCase().includes("wood")) {
      inferred.push("Metal + Wood");
    }
    if (matStr.includes("glass") || matStr.includes("marble") || matStr.includes("stone")) {
      inferred.push("Metal + Glass / Marble");
    }
    materials = [...new Set(inferred)];
  }

  // Colors (merge explicit product.colors + normalized variant finishes/labels)
  const explicitColors = parseStringList(product?.colors);
  const variantColors = variants
    .map((v) => normalizeColorName(v.finish || v.label))
    .filter(Boolean);
  const colors = [...new Set([...explicitColors, ...variantColors])];

  // Placement
  let placement = parseStringList(product?.placement);
  if (placement.length === 0) {
    const text = `${product?.name || ""} ${product?.category?.name || ""}`.toLowerCase();
    if (text.includes("wall") || text.includes("floating") || text.includes("corner") || text.includes("hook")) {
      placement.push("Wall-Mounted");
    }
    if (text.includes("freestanding") || text.includes("rack") || text.includes("stand") || text.includes("console") || text.includes("table") || text.includes("bookshelf")) {
      placement.push("Freestanding");
    }
    if (text.includes("tabletop") || text.includes("candle") || text.includes("sculpture")) {
      placement.push("Tabletop");
    }
    if (text.includes("outdoor") || text.includes("garden") || text.includes("bbq") || text.includes("patio") || text.includes("gate")) {
      placement.push("Outdoor");
    }
    placement = [...new Set(placement)];
  }

  // Rooms
  const rooms = parseStringList(product?.rooms);

  // Size bucket
  let sizeBucket = String(product?.sizeBucket || "").trim();
  if (!SIZE_BUCKET_OPTIONS.includes(sizeBucket)) {
    const dims = [...String(product?.size || "").matchAll(/(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
    const maxDim = dims.length > 0 ? Math.max(...dims) : 24;
    if (maxDim <= 24) sizeBucket = "Compact";
    else if (maxDim <= 42) sizeBucket = "Medium";
    else sizeBucket = "Large";
  }

  // Hidden search keywords
  const searchKeywords = parseStringList(product?.searchKeywords);

  return {
    availability,
    materials,
    colors,
    placement,
    rooms,
    sizeBucket,
    searchKeywords,
  };
}

/**
 * Builds visual color swatch dots for a Product Card (from variants first, falling back to colors).
 */
export function getProductColorSwatches(product) {
  const variants = parseProductVariants(product?.variants);
  if (variants.length > 0) {
    const seen = new Set();
    const out = [];
    for (const v of variants) {
      const label = v.finish || v.label;
      const key = label.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        label,
        hex: getColorHex(v.finish || v.label),
        availability: resolveVariantAvailability(v, product),
        inStock: v.stock > 0,
      });
    }
    return out;
  }
  const facets = extractProductFacets(product);
  return facets.colors.map((c) => ({
    label: c,
    hex: getColorHex(c),
    availability: facets.availability,
    inStock: Number(product?.stock ?? 0) > 0,
  }));
}

/**
 * Layer 2 Dynamic Visibility Rule:
 * Returns ONLY main categories with totalProducts > 0 and ONLY sub-categories with active product count > 0.
 * Excludes empty categories cleanly from storefront navigation, dropdowns, and category pills.
 */
export function filterActiveCategoryTree(roots = []) {
  return (Array.isArray(roots) ? roots : [])
    .filter((root) => (root.totalProducts ?? 0) > 0)
    .map((root) => ({
      ...root,
      children: (Array.isArray(root.children) ? root.children : []).filter(
        (ch) => (ch._count?.products ?? ch.count ?? 0) > 0
      ),
    }));
}

/**
 * Layer 3 Smart Search:
 * Case-insensitive multi-token partial matching across title, description, category,
 * sub-category, materials, colors, placement, rooms, variants, and hidden searchKeywords
 * (including Roman Urdu & local buyer terms like "kona shelf", "loha rack", "wall stand").
 * Returns a positive relevance score (higher = stronger match) or 0 if not matched.
 */
export function scoreSmartSearch(product, rawQuery) {
  const q = String(rawQuery || "").trim().toLowerCase();
  if (!q) return 1;
  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 1;

  const facets = extractProductFacets(product);
  const variants = parseProductVariants(product?.variants);

  const title = String(product?.name || "").toLowerCase();
  const slug = String(product?.slug || "").replace(/-/g, " ").toLowerCase();
  const description = String(product?.description || "").toLowerCase();
  const catName = String(product?.category?.name || "").toLowerCase();
  const parentCatName = String(product?.category?.parent?.name || product?.category?.parentName || "").toLowerCase();
  const matText = `${product?.material || ""} ${facets.materials.join(" ")}`.toLowerCase();
  const colorText = `${facets.colors.join(" ")} ${variants.map((v) => `${v.label} ${v.finish}`).join(" ")}`.toLowerCase();
  const placeText = facets.placement.join(" ").toLowerCase();
  const roomText = facets.rooms.join(" ").toLowerCase();
  const keywordText = facets.searchKeywords.join(" ").toLowerCase();
  const availText = facets.availability === "ready-made" ? "ready made in stock ready to ship" : "made to order custom";

  const haystack = [
    title,
    slug,
    catName,
    parentCatName,
    keywordText,
    matText,
    colorText,
    placeText,
    roomText,
    availText,
    description,
  ].join(" ");

  // Every query token must match at least partially somewhere in the product's searchable fields
  for (const tok of tokens) {
    if (!haystack.includes(tok)) return 0;
  }

  // Score relevance so exact title & keyword matches rank highest
  let score = 10;
  if (title.includes(q)) score += 60;
  if (keywordText.includes(q)) score += 45;
  if (catName.includes(q) || parentCatName.includes(q)) score += 35;
  for (const tok of tokens) {
    if (title.includes(tok)) score += 20;
    if (keywordText.includes(tok)) score += 16;
    if (catName.includes(tok) || parentCatName.includes(tok)) score += 12;
    if (colorText.includes(tok) || matText.includes(tok) || placeText.includes(tok) || roomText.includes(tok)) score += 8;
    if (description.includes(tok)) score += 4;
  }
  return score;
}

/** Normalizes legacy category slugs ("ready-made", "custom") cleanly into composable filter state. */
export function normalizeCatalogFilters(raw = {}) {
  let category = String(raw.category || "").trim();
  let availability = parseStringList(raw.availability);

  if (category === "ready-made") {
    category = "";
    if (!availability.includes("ready-made")) availability.push("ready-made");
  } else if (category === "custom") {
    category = "custom-fabrication";
  }

  const minPrice = raw.minPrice !== undefined && raw.minPrice !== "" && raw.minPrice !== null ? Number(raw.minPrice) : null;
  const maxPrice = raw.maxPrice !== undefined && raw.maxPrice !== "" && raw.maxPrice !== null ? Number(raw.maxPrice) : null;

  return {
    q: String(raw.q || "").trim(),
    category,
    availability: availability.filter((a) => a === "ready-made" || a === "made-to-order"),
    materials: parseStringList(raw.material ?? raw.materials),
    colors: parseStringList(raw.color ?? raw.colors),
    placement: parseStringList(raw.placement),
    rooms: parseStringList(raw.room ?? raw.rooms),
    sizeBuckets: parseStringList(raw.size ?? raw.sizeBucket ?? raw.sizeBuckets).filter((s) =>
      SIZE_BUCKET_OPTIONS.includes(s)
    ),
    minPrice: Number.isFinite(minPrice) && minPrice > 0 ? Math.round(minPrice) : null,
    maxPrice: Number.isFinite(maxPrice) && maxPrice > 0 ? Math.round(maxPrice) : null,
    inStock: Boolean(raw.inStock),
    sort: String(raw.sort || "newest").trim() || "newest",
  };
}

function matchesCategorySlug(product, categorySlug) {
  if (!categorySlug) return true;
  const cSlug = product?.category?.slug || "";
  const pSlug = product?.category?.parent?.slug || product?.category?.parentSlug || "";
  return cSlug === categorySlug || pSlug === categorySlug;
}

function productMatchesFilters(product, filters, ignoreFacet = null) {
  const facets = extractProductFacets(product);

  if (ignoreFacet !== "category" && filters.category && !matchesCategorySlug(product, filters.category)) {
    return false;
  }
  if (ignoreFacet !== "availability" && filters.availability.length > 0) {
    const isReadyInStock = facets.availability === "ready-made" && Number(product?.stock ?? 0) > 0;
    const matched = filters.availability.some((a) =>
      a === "ready-made" ? isReadyInStock : facets.availability === "made-to-order"
    );
    if (!matched) return false;
  }
  if (ignoreFacet !== "materials" && filters.materials.length > 0) {
    if (!filters.materials.some((m) => facets.materials.includes(m))) return false;
  }
  if (ignoreFacet !== "colors" && filters.colors.length > 0) {
    if (!filters.colors.some((c) => facets.colors.includes(c))) return false;
  }
  if (ignoreFacet !== "placement" && filters.placement.length > 0) {
    if (!filters.placement.some((p) => facets.placement.includes(p))) return false;
  }
  if (ignoreFacet !== "rooms" && filters.rooms.length > 0) {
    if (!filters.rooms.some((r) => facets.rooms.includes(r))) return false;
  }
  if (ignoreFacet !== "sizeBuckets" && filters.sizeBuckets.length > 0) {
    if (!filters.sizeBuckets.includes(facets.sizeBucket)) return false;
  }
  if (filters.inStock && Number(product?.stock ?? 0) <= 0) {
    return false;
  }
  const price = Number(product?.price ?? 0);
  if (filters.minPrice !== null && price < filters.minPrice) return false;
  if (filters.maxPrice !== null && price > filters.maxPrice) return false;
  if (filters.q && scoreSmartSearch(product, filters.q) <= 0) return false;

  return true;
}

/**
 * Applies all composable filters + smart search scoring + sorting, and computes dynamic
 * facet option counts (showing only options matching >= 1 active product in the catalog!).
 */
export function filterCatalogProducts(allProducts = [], rawFilters = {}) {
  const filters = normalizeCatalogFilters(rawFilters);
  const activePool = Array.isArray(allProducts) ? allProducts : [];

  // Filter + score matching products
  const scored = [];
  for (const p of activePool) {
    if (!productMatchesFilters(p, filters)) continue;
    const score = filters.q ? scoreSmartSearch(p, filters.q) : 0;
    scored.push({ product: p, score });
  }

  // Sort results
  scored.sort((a, b) => {
    if (filters.q && filters.sort === "newest" && b.score !== a.score) {
      return b.score - a.score;
    }
    const pa = a.product;
    const pb = b.product;
    switch (filters.sort) {
      case "oldest":
        return new Date(pa.createdAt || 0).getTime() - new Date(pb.createdAt || 0).getTime();
      case "price-asc":
        return (pa.price ?? 0) - (pb.price ?? 0);
      case "price-desc":
        return (pb.price ?? 0) - (pa.price ?? 0);
      case "name":
        return String(pa.name || "").localeCompare(String(pb.name || ""));
      case "newest":
      default:
        return new Date(pb.createdAt || 0).getTime() - new Date(pa.createdAt || 0).getTime() || (pb.id ?? 0) - (pa.id ?? 0);
    }
  });

  // Compute dynamic facet option counts (excluding the facet's own selection so users can toggle sibling options cleanly,
  // while keeping only options that exist on >= 1 active product in the current catalog!).
  const countOptions = (facetKey, optionsList, extractor) => {
    const subset = activePool.filter((p) => productMatchesFilters(p, filters, facetKey));
    const counts = new Map();
    for (const p of subset) {
      const vals = extractor(p, extractProductFacets(p));
      for (const v of vals) {
        counts.set(v, (counts.get(v) || 0) + 1);
      }
    }
    return optionsList
      .map((opt) => {
        const value = typeof opt === "string" ? opt : opt.value;
        const label = typeof opt === "string" ? opt : opt.label || opt.value;
        const hex = typeof opt === "object" && opt.hex ? opt.hex : undefined;
        return { value, label, ...(hex ? { hex } : {}), count: counts.get(value) || 0 };
      })
      .filter((item) => item.count > 0 || (filters[facetKey] || []).includes(item.value));
  };

  const facets = {
    availability: countOptions("availability", AVAILABILITY_OPTIONS, (p, f) =>
      f.availability === "ready-made" && Number(p.stock ?? 0) > 0 ? ["ready-made"] : ["made-to-order"]
    ),
    materials: countOptions("materials", MATERIAL_OPTIONS, (_p, f) => f.materials),
    colors: countOptions("colors", COLOR_OPTIONS, (_p, f) => f.colors),
    placement: countOptions("placement", PLACEMENT_OPTIONS, (_p, f) => f.placement),
    rooms: countOptions("rooms", ROOM_OPTIONS, (_p, f) => f.rooms),
    sizeBuckets: countOptions("sizeBuckets", SIZE_BUCKET_OPTIONS, (_p, f) => [f.sizeBucket]),
  };

  return {
    products: scored.map((s) => s.product),
    filters,
    facets,
  };
}

/** Builds a clean, shareable /shop query URL from active multi-facet filter state (safe on both server & client). */
export function buildShopUrl(state = {}) {
  const p = new URLSearchParams();
  if (state.category) p.set("category", state.category);
  if (state.q?.trim()) p.set("q", state.q.trim());
  if (state.sort && state.sort !== "newest") p.set("sort", state.sort);
  if (state.availability?.length) p.set("availability", state.availability.join(","));
  if (state.materials?.length) p.set("material", state.materials.join(","));
  if (state.colors?.length) p.set("color", state.colors.join(","));
  if (state.placement?.length) p.set("placement", state.placement.join(","));
  if (state.rooms?.length) p.set("room", state.rooms.join(","));
  if (state.sizeBuckets?.length) p.set("size", state.sizeBuckets.join(","));
  if (state.minPrice) p.set("minPrice", String(state.minPrice));
  if (state.maxPrice) p.set("maxPrice", String(state.maxPrice));
  if (state.inStock) p.set("inStock", "1");
  const qs = p.toString();
  return qs ? `/shop?${qs}` : "/shop";
}

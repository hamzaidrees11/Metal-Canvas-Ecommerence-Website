import Link from "next/link";
import { findShopCatalogWithFacets, getCategoryTree } from "@/lib/catalog";
import { buildBreadcrumbLd, buildCollectionItemListLd, getCanonicalBase } from "@/lib/seo";
import { buildShopUrl } from "@/lib/catalog-taxonomy";
import ProductCard from "@/components/ProductCard";
import ShopToolbar from "@/components/ShopToolbar";
import ShopFilterSidebar from "@/components/ShopFilterSidebar";
import JsonLd from "@/components/JsonLd";

export const dynamic = "force-dynamic";

export async function generateMetadata({ searchParams }) {
  const sp = await searchParams;
  const category = typeof sp.category === "string" ? sp.category : "";
  const availability = typeof sp.availability === "string" ? sp.availability : "";
  const { all } = await getCategoryTree();
  const active = category ? all.find((c) => c.slug === category) : null;

  const isReadyOnly = availability === "ready-made" || category === "ready-made";
  const title = active
    ? `${active.name} — Handcrafted Metal Decor in Pakistan`
    : isReadyOnly
      ? "Ready-Made In-Stock Metal Shelves & Racks — Ready to Ship Pakistan"
      : "All Metal Products — Shelves, Racks, Furniture & Decor";
  const description =
    active?.description ||
    "Shop ready-made and custom-fabricated metal shelves, display racks, furniture, showpieces, partitions, and outdoor metalwork crafted in Pakistan.";
  const canonical = active ? `/shop?category=${encodeURIComponent(active.slug)}` : "/shop";

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      url: canonical,
      images: active?.image ? [{ url: active.image, alt: active.name }] : [{ url: "/images/console_stand.jpg" }],
    },
  };
}

export default async function ShopPage({ searchParams }) {
  const sp = await searchParams;
  const rawOpts = {
    q: typeof sp.q === "string" ? sp.q.trim() : "",
    category: typeof sp.category === "string" ? sp.category : "",
    availability: typeof sp.availability === "string" ? sp.availability : "",
    material: typeof sp.material === "string" ? sp.material : "",
    color: typeof sp.color === "string" ? sp.color : "",
    placement: typeof sp.placement === "string" ? sp.placement : "",
    room: typeof sp.room === "string" ? sp.room : "",
    size: typeof sp.size === "string" ? sp.size : "",
    sort: typeof sp.sort === "string" ? sp.sort : "newest",
    minPrice: sp.minPrice ? parseInt(sp.minPrice, 10) : undefined,
    maxPrice: sp.maxPrice ? parseInt(sp.maxPrice, 10) : undefined,
    inStock: sp.inStock === "1",
    page: Math.max(1, parseInt(sp.page, 10) || 1),
    limit: 12,
  };

  const [result, { activeRoots, all }] = await Promise.all([
    findShopCatalogWithFacets(rawOpts),
    getCategoryTree(),
  ]);

  const { products, total, page, totalPages, filters, facets } = result;

  // Dynamic Visibility Rule: only categories/sub-categories with activeProductCount > 0 appear
  const visibleRoots = activeRoots.filter((r) => r.slug !== "custom-fabrication");
  const active = filters.category ? all.find((c) => c.slug === filters.category) : null;
  const activeParent = active?.parentId ? all.find((c) => c.id === active.parentId) : null;
  const allCount = visibleRoots.reduce((n, r) => n + r.totalProducts, 0);

  const isReadyOnly =
    !active && filters.availability.length === 1 && filters.availability[0] === "ready-made";

  const hrefFor = (overrides = {}) => {
    const merged = { ...filters, ...overrides };
    const baseHref = buildShopUrl(merged);
    if (overrides.page && overrides.page > 1) {
      return `${baseHref}${baseHref.includes("?") ? "&" : "?"}page=${overrides.page}`;
    }
    return baseHref;
  };

  const base = getCanonicalBase(process.env);
  const collectionLd = buildCollectionItemListLd({
    title: active ? active.name : isReadyOnly ? "Ready-Made Metal Decor & Racks" : "All Metal Products",
    description:
      active?.description ||
      "Handcrafted decorative metal shelves, freestanding racks, furniture, showpieces & custom metalwork delivered across Pakistan.",
    products,
    urlPath: active ? `/shop?category=${encodeURIComponent(active.slug)}` : "/shop",
    baseUrl: base,
  });

  const crumbs = [
    { name: "Home", path: "/" },
    { name: "All Products", path: "/shop" },
    ...(activeParent ? [{ name: activeParent.name, path: `/shop?category=${encodeURIComponent(activeParent.slug)}` }] : []),
    ...(active ? [{ name: active.name, path: `/shop?category=${encodeURIComponent(active.slug)}` }] : []),
  ];

  const serializableCats = visibleRoots.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    totalProducts: r.totalProducts,
    children: (r.children || []).map((ch) => ({
      id: ch.id,
      name: ch.name,
      slug: ch.slug,
      count: ch._count?.products ?? 0,
    })),
  }));

  return (
    <div className="container">
      <JsonLd data={collectionLd} />
      <JsonLd data={buildBreadcrumbLd(crumbs, base)} />

      <header
        className="page-head"
        style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: "1rem", flexWrap: "wrap" }}
      >
        <div>
          <nav className="crumbs" aria-label="Breadcrumb" style={{ marginBottom: "0.5rem" }}>
            <Link href="/">Home</Link>/
            <Link href="/shop">All Products</Link>
            {activeParent && (
              <>
                /<Link href={`/shop?category=${encodeURIComponent(activeParent.slug)}`}>{activeParent.name}</Link>
              </>
            )}
            {active && (
              <>
                /<span>{active.name}</span>
              </>
            )}
          </nav>
          <span className="eyebrow">
            {activeParent
              ? `${activeParent.name} · Sub-category`
              : active
                ? "Category"
                : isReadyOnly
                  ? "Ready to Ship · In Stock"
                  : "Full Catalog"}
          </span>
          <h1 style={{ marginTop: "0.45rem" }}>
            {active ? active.name : isReadyOnly ? "Ready-Made Collection" : "All metal products"}
          </h1>
          <p className="lead">
            {active?.description ||
              (isReadyOnly
                ? "In-stock metal shelves, display racks, and decor handcrafted and ready to dispatch nationwide."
                : "Filter by category, material, finish, placement, room, or size — or request a 100% custom piece.")}
          </p>
        </div>
        <Link href="/custom-design" className="btn btn-brass btn-sm">
          Request Custom Order →
        </Link>
      </header>

      {/* Dynamic Active Category Pills Bar (only categories/sub-categories with activeProductCount > 0) */}
      <nav className="shop-cat-bar" aria-label="Active categories">
        <Link
          href="/shop"
          className={`shop-cat-pill ${!filters.category && !isReadyOnly ? "active" : ""}`}
          id="filter-all"
        >
          All Products <span>{allCount}</span>
        </Link>
        <Link
          href="/shop?availability=ready-made"
          className={`shop-cat-pill ${isReadyOnly ? "active" : ""}`}
          id="filter-ready-made"
        >
          Ready-Made
        </Link>
        {visibleRoots.map((root) => (
          <div key={root.id} style={{ display: "contents" }}>
            <Link
              href={hrefFor({ category: root.slug })}
              className={`shop-cat-pill ${filters.category === root.slug ? "active" : ""}`}
              id={`filter-${root.slug}`}
            >
              {root.name} <span>{root.totalProducts}</span>
            </Link>
            {(root.children || []).map((ch) => (
              <Link
                key={ch.id}
                href={hrefFor({ category: ch.slug })}
                className={`shop-cat-pill ${filters.category === ch.slug ? "active" : ""}`}
                id={`filter-${ch.slug}`}
              >
                {ch.name} <span>{ch._count?.products ?? 0}</span>
              </Link>
            ))}
          </div>
        ))}
      </nav>

      <section className="shop-layout" style={{ paddingBottom: "3.5rem" }}>
        <ShopFilterSidebar
          key={JSON.stringify(filters)}
          filters={filters}
          facets={facets}
          categories={serializableCats}
          allCount={allCount}
        />

        <div className="shop-results-col">
          <ShopToolbar
            key={`tb-${JSON.stringify(filters)}`}
            filters={filters}
            facets={facets}
            count={total}
            categories={serializableCats}
            allCount={allCount}
            activeCategoryName={active?.name || ""}
          />

          {products.length > 0 ? (
            <>
              <div className="product-grid">
                {products.map((p, idx) => (
                  <ProductCard key={p.id} product={p} priority={idx < 2} />
                ))}
              </div>
              {totalPages > 1 && (
                <nav className="pagination" aria-label="Pagination">
                  {page > 1 && (
                    <Link href={hrefFor({ page: page - 1 })} className="btn btn-ghost btn-sm">
                      ← Previous
                    </Link>
                  )}
                  <span className="muted" style={{ fontSize: "0.9rem" }}>
                    Page {page} of {totalPages}
                  </span>
                  {page < totalPages && (
                    <Link href={hrefFor({ page: page + 1 })} className="btn btn-ghost btn-sm">
                      Next →
                    </Link>
                  )}
                </nav>
              )}
            </>
          ) : (
            <div className="empty">
              <h3>No products found — Request a Custom Order</h3>
              <p className="muted">
                {filters.q
                  ? `We couldn’t find an exact ready-made match for “${filters.q}”. Clear filters or share your sketch/dimensions and we’ll fabricate it custom for you.`
                  : "Try removing a filter — or send us your exact measurements and reference photo for a bespoke piece."}
              </p>
              <div style={{ display: "flex", gap: "0.6rem", justifyContent: "center", flexWrap: "wrap" }}>
                <Link href="/shop" className="btn btn-ghost btn-sm">
                  Clear All Filters
                </Link>
                <Link href="/custom-design" className="btn btn-brass btn-sm">
                  Request a Custom Order →
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

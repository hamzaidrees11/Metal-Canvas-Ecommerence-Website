import Link from "next/link";
import { findShopCatalogWithFacets } from "@/lib/catalog";
import { buildBreadcrumbLd, buildCollectionItemListLd, getCanonicalBase } from "@/lib/seo";
import { buildShopUrl } from "@/lib/catalog-taxonomy";
import ProductCard from "@/components/ProductCard";
import ShopToolbar from "@/components/ShopToolbar";
import JsonLd from "@/components/JsonLd";

export const dynamic = "force-dynamic";

export async function generateMetadata({ searchParams }) {
  const sp = await searchParams;
  const availability = typeof sp.availability === "string" ? sp.availability : "";
  const category = typeof sp.category === "string" ? sp.category : "";
  const isReadyOnly = availability === "ready-made" || category === "ready-made";

  const title = isReadyOnly
    ? "Ready-Made Metal Shelves & Decor — Ready to Ship Pakistan"
    : "All Metal Products — Shelves, Racks, Furniture & Decor";
  const description =
    "Shop ready-made and custom-fabricated metal shelves, display racks, furniture, showpieces, and decor crafted in Pakistan.";
  const canonical = isReadyOnly ? "/shop?availability=ready-made" : "/shop";

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      url: canonical,
      images: [{ url: "/images/console_stand.jpg" }],
    },
  };
}

export default async function ShopPage({ searchParams }) {
  const sp = await searchParams;
  const rawOpts = {
    q: typeof sp.q === "string" ? sp.q.trim() : "",
    category: typeof sp.category === "string" ? sp.category : "",
    availability: typeof sp.availability === "string" ? sp.availability : "",
    sort: typeof sp.sort === "string" ? sp.sort : "newest",
    minPrice: sp.minPrice ? parseInt(sp.minPrice, 10) : undefined,
    maxPrice: sp.maxPrice ? parseInt(sp.maxPrice, 10) : undefined,
    inStock: sp.inStock === "1",
    page: Math.max(1, parseInt(sp.page, 10) || 1),
    limit: 12,
  };

  const result = await findShopCatalogWithFacets(rawOpts);
  const { products, total, page, totalPages, filters } = result;

  const isReadyOnly =
    filters.availability.length === 1 && filters.availability[0] === "ready-made";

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
    title: isReadyOnly ? "Ready-Made Metal Decor & Racks" : "All Metal Products",
    description:
      "Handcrafted decorative metal shelves, freestanding racks, furniture, showpieces & custom metalwork delivered across Pakistan.",
    products,
    urlPath: isReadyOnly ? "/shop?availability=ready-made" : "/shop",
    baseUrl: base,
  });

  const crumbs = [
    { name: "Home", path: "/" },
    { name: isReadyOnly ? "Ready-Made" : "All Products", path: isReadyOnly ? "/shop?availability=ready-made" : "/shop" },
  ];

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
            <span>{isReadyOnly ? "Ready-Made" : "All Products"}</span>
          </nav>
          <span className="eyebrow">
            {isReadyOnly ? "Ready to Ship · In Stock" : "Metal Canvas Catalog"}
          </span>
          <h1 style={{ marginTop: "0.45rem" }}>
            {isReadyOnly ? "Ready-Made Collection" : "All Products"}
          </h1>
          <p className="lead">
            {isReadyOnly
              ? "In-stock handcrafted metal shelves, display racks, and decor ready to dispatch nationwide."
              : "Browse our handcrafted metal pieces — or order a 100% custom design built to your exact measurements."}
          </p>
        </div>
        <Link href="/custom-design" className="btn btn-brass btn-sm">
          Custom Order →
        </Link>
      </header>

      {/* Simple 3-option navigation bar: All Products, Ready-Made, Custom Order */}
      <nav className="shop-cat-bar" aria-label="Catalog views">
        <Link
          href="/shop"
          className={`shop-cat-pill ${!isReadyOnly ? "active" : ""}`}
          id="filter-all"
        >
          All Products
        </Link>
        <Link
          href="/shop?availability=ready-made"
          className={`shop-cat-pill ${isReadyOnly ? "active" : ""}`}
          id="filter-ready-made"
        >
          Ready-Made
        </Link>
        <Link href="/custom-design" className="shop-cat-pill" id="filter-custom-order">
          Custom Order →
        </Link>
      </nav>

      <section style={{ paddingBottom: "3.5rem" }}>
        <ShopToolbar
          key={`tb-${JSON.stringify(filters)}`}
          filters={filters}
          count={total}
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
                ? `We couldn’t find a match for “${filters.q}”. Clear search or share your sketch/dimensions and we’ll fabricate it custom for you.`
                : "Try clearing your filters — or send us your exact measurements and reference photo for a custom piece."}
            </p>
            <div style={{ display: "flex", gap: "0.6rem", justifyContent: "center", flexWrap: "wrap" }}>
              <Link href="/shop" className="btn btn-ghost btn-sm">
                View All Products
              </Link>
              <Link href="/custom-design" className="btn btn-brass btn-sm">
                Request a Custom Order →
              </Link>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

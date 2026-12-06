import Link from "next/link";
import { findShopProductsPaginated, getCategoryTree } from "@/lib/catalog";
import { buildBreadcrumbLd, buildCollectionItemListLd, getCanonicalBase } from "@/lib/seo";
import ProductCard from "@/components/ProductCard";
import ShopToolbar from "@/components/ShopToolbar";
import JsonLd from "@/components/JsonLd";

export const dynamic = "force-dynamic";

export async function generateMetadata({ searchParams }) {
  const sp = await searchParams;
  const category = typeof sp.category === "string" ? sp.category : "";
  const { all } = await getCategoryTree();
  const active = category ? all.find((c) => c.slug === category) : null;
  const title = active ? `${active.name} — Handcrafted Metal Decor in Pakistan` : "Shop Ready-Made & Custom Metal Decor";
  const description =
    active?.description ||
    "Browse Ready Made decorative metal shelves, stands, tabletop art pieces, jali room partitions, Islamic calligraphy, clocks, and Custom metalwork crafted in Lahore, Pakistan.";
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
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const category = typeof sp.category === "string" ? sp.category : "";
  const sort = typeof sp.sort === "string" ? sp.sort : "newest";
  const minPrice = sp.minPrice ? parseInt(sp.minPrice, 10) : undefined;
  const maxPrice = sp.maxPrice ? parseInt(sp.maxPrice, 10) : undefined;
  const inStock = sp.inStock === "1";
  const page = Math.max(1, parseInt(sp.page, 10) || 1);

  const [result, { roots, all }] = await Promise.all([
    findShopProductsPaginated({
      q: q || undefined,
      category: category || undefined,
      sort,
      minPrice: Number.isFinite(minPrice) ? minPrice : undefined,
      maxPrice: Number.isFinite(maxPrice) ? maxPrice : undefined,
      inStock,
      page,
      limit: 12,
    }),
    getCategoryTree(),
  ]);

  const { products, total, totalPages } = result;
  const active = all.find((c) => c.slug === category);
  const activeParent = active?.parentId ? all.find((c) => c.id === active.parentId) : null;
  const allCount = roots.reduce((n, r) => n + r.totalProducts, 0);

  const hrefFor = (overrides = {}) => {
    const merged = {
      category,
      q,
      sort,
      minPrice: Number.isFinite(minPrice) ? minPrice : "",
      maxPrice: Number.isFinite(maxPrice) ? maxPrice : "",
      inStock,
      page: 1,
      ...overrides,
    };
    const p = new URLSearchParams();
    if (merged.category) p.set("category", merged.category);
    if (merged.q) p.set("q", merged.q);
    if (merged.sort && merged.sort !== "newest") p.set("sort", merged.sort);
    if (merged.minPrice) p.set("minPrice", String(merged.minPrice));
    if (merged.maxPrice) p.set("maxPrice", String(merged.maxPrice));
    if (merged.inStock) p.set("inStock", "1");
    if (merged.page && merged.page > 1) p.set("page", String(merged.page));
    const s = p.toString();
    return s ? `/shop?${s}` : "/shop";
  };

  const base = getCanonicalBase(process.env);
  const collectionLd = buildCollectionItemListLd({
    title: active ? active.name : "All Metal Decor & Shelves",
    description: active?.description || "Ready-made and custom metal shelves, stands, partitions & wall art made in Lahore, Pakistan.",
    products,
    urlPath: active ? `/shop?category=${encodeURIComponent(active.slug)}` : "/shop",
    baseUrl: base,
  });
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Shop", path: "/shop" },
    ...(activeParent ? [{ name: activeParent.name, path: `/shop?category=${encodeURIComponent(activeParent.slug)}` }] : []),
    ...(active ? [{ name: active.name, path: `/shop?category=${encodeURIComponent(active.slug)}` }] : []),
  ];

  const serializableCats = roots.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    totalProducts: r.totalProducts,
    children: r.children.map((ch) => ({
      id: ch.id,
      name: ch.name,
      slug: ch.slug,
      count: ch._count.products,
    })),
  }));

  return (
    <div className="container">
      <JsonLd data={collectionLd} />
      <JsonLd data={buildBreadcrumbLd(crumbs, base)} />
      <header className="page-head" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: "1rem", flexWrap: "wrap" }}>
        <div>
          <span className="eyebrow">
            {activeParent ? `${activeParent.name} · Sub-category` : active ? "Category" : "All collections"}
          </span>
          <h1 style={{ marginTop: "0.5rem" }}>{active ? active.name : "All metal decor & shelves"}</h1>
          <p className="lead">
            {active?.description || "Browse Ready Made shelves, stands & art pieces, or order a custom bespoke design."}
          </p>
        </div>
        <Link href="/custom-design" className="btn btn-brass btn-sm">
          Open Custom Design Studio →
        </Link>
      </header>

      <nav className="shop-cat-bar" aria-label="Categories">
        <Link href={hrefFor({ category: "" })} className={`shop-cat-pill ${!category ? "active" : ""}`} id="filter-all">
          All <span>{allCount}</span>
        </Link>
        {roots.map((root) => (
          <div key={root.id} style={{ display: "contents" }}>
            <Link
              href={hrefFor({ category: root.slug })}
              className={`shop-cat-pill ${category === root.slug ? "active" : ""}`}
              id={`filter-${root.slug}`}
            >
              {root.name} <span>{root.totalProducts}</span>
            </Link>
            {root.children.map((ch) => (
              <Link
                key={ch.id}
                href={hrefFor({ category: ch.slug })}
                className={`shop-cat-pill ${category === ch.slug ? "active" : ""}`}
                id={`filter-${ch.slug}`}
              >
                {ch.name} <span>{ch._count.products}</span>
              </Link>
            ))}
          </div>
        ))}
      </nav>

      <section style={{ paddingBottom: "3rem" }}>
        {(category === "custom" || activeParent?.slug === "custom") && (
          <div className="demo-box" style={{ marginBottom: "1.25rem", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
            <span>
              <strong>Want something 100% custom-built from your own sketch or photo?</strong> Submit exact dimensions &amp; photos for a free 24-hour quote.
            </span>
            <Link href="/custom-design" className="btn btn-brass btn-sm">
              Upload Custom Design
            </Link>
          </div>
        )}

        <ShopToolbar
          key={`${q}-${sort}-${category}-${minPrice}-${maxPrice}-${inStock}`}
          q={q}
          sort={sort}
          category={category}
          minPrice={Number.isFinite(minPrice) ? minPrice : ""}
          maxPrice={Number.isFinite(maxPrice) ? maxPrice : ""}
          inStock={inStock}
          count={total}
          categories={serializableCats}
          allCount={allCount}
        />
        {products.length ? (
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
            <h3>No pieces matched</h3>
            <p className="muted">Try another category or adjust filters — or let us custom-craft exactly what you have in mind.</p>
            <div style={{ display: "flex", gap: "0.6rem", justifyContent: "center", flexWrap: "wrap" }}>
              <Link href="/shop" className="btn btn-ghost btn-sm">
                Clear filters
              </Link>
              <Link href="/custom-design" className="btn btn-brass btn-sm">
                Order a custom design
              </Link>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

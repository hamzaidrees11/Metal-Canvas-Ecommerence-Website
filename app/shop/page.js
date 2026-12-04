import Link from "next/link";
import { findProductsPaginated, getCategories } from "@/lib/catalog";
import ProductCard from "@/components/ProductCard";
import ShopToolbar from "@/components/ShopToolbar";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Shop Ready-Made Metal Decor, Shelves & Art Pieces",
  description:
    "Browse decorative metal shelves, sculptures, tabletop art pieces, planter & console stands, room partitions, Islamic art, clocks and name plates. Prices in PKR with nationwide delivery.",
};

export default async function ShopPage({ searchParams }) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const category = typeof sp.category === "string" ? sp.category : "";
  const sort = typeof sp.sort === "string" ? sp.sort : "newest";
  const minPrice = sp.minPrice ? parseInt(sp.minPrice, 10) : undefined;
  const maxPrice = sp.maxPrice ? parseInt(sp.maxPrice, 10) : undefined;
  const inStock = sp.inStock === "1";
  const page = Math.max(1, parseInt(sp.page, 10) || 1);

  const [result, categories] = await Promise.all([
    findProductsPaginated({
      q: q || undefined,
      category: category || undefined,
      sort,
      minPrice: Number.isFinite(minPrice) ? minPrice : undefined,
      maxPrice: Number.isFinite(maxPrice) ? maxPrice : undefined,
      inStock,
      page,
      limit: 12,
    }),
    getCategories(),
  ]);

  const { products, total, totalPages } = result;
  const active = categories.find((c) => c.slug === category);
  const allCount = categories.reduce((n, c) => n + c._count.products, 0);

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

  const hasFilters = Boolean(category || q || Number.isFinite(minPrice) || Number.isFinite(maxPrice) || inStock);

  return (
    <div className="container">
      <header className="page-head" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: "1rem", flexWrap: "wrap" }}>
        <div>
          <span className="eyebrow">{active ? "Collection" : "Ready-made designs"}</span>
          <h1 style={{ marginTop: "0.5rem" }}>{active ? active.name : "All metal decor & shelves"}</h1>
          <p className="lead">
            {active?.description || "Decorative shelves, art pieces, stands, partitions, clocks, and calligraphy crafted in Lahore."}
          </p>
        </div>
        <Link href="/custom-design" className="btn btn-brass btn-sm">
          Want a custom design instead? →
        </Link>
      </header>

      <div className="shop-layout">
        <aside className="filters" aria-label="Filters">
          <div className="filter-group">
            <h3>Categories</h3>
            <ul className="filter-list">
              <li>
                <Link href={hrefFor({ category: "" })} className={!category ? "active" : ""} id="filter-all">
                  All <span>{allCount}</span>
                </Link>
              </li>
              {categories.map((c) => (
                <li key={c.id}>
                  <Link href={hrefFor(c.slug ? { category: c.slug } : {})} className={category === c.slug ? "active" : ""} id={`filter-${c.slug}`}>
                    {c.name} <span>{c._count.products}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="filter-group">
            <h3>Price (PKR)</h3>
            <form action="/shop" method="get" style={{ display: "grid", gap: "0.55rem" }}>
              {category && <input type="hidden" name="category" value={category} />}
              {q && <input type="hidden" name="q" value={q} />}
              {sort !== "newest" && <input type="hidden" name="sort" value={sort} />}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
                <input
                  name="minPrice"
                  type="number"
                  min="0"
                  placeholder="Min"
                  defaultValue={Number.isFinite(minPrice) ? minPrice : ""}
                  className="input"
                  aria-label="Minimum price"
                />
                <input
                  name="maxPrice"
                  type="number"
                  min="0"
                  placeholder="Max"
                  defaultValue={Number.isFinite(maxPrice) ? maxPrice : ""}
                  className="input"
                  aria-label="Maximum price"
                />
              </div>
              <label className="checkbox" style={{ fontSize: "0.88rem" }}>
                <input type="checkbox" name="inStock" value="1" defaultChecked={inStock} />
                In stock only
              </label>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <button type="submit" className="btn btn-sm" style={{ flex: 1 }}>
                  Apply
                </button>
                {hasFilters && (
                  <Link href="/shop" className="btn btn-ghost btn-sm">
                    Reset
                  </Link>
                )}
              </div>
            </form>
          </div>
        </aside>

        <section>
          <ShopToolbar
            key={`${q}-${minPrice}-${maxPrice}-${inStock}`}
            q={q}
            sort={sort}
            category={category}
            minPrice={Number.isFinite(minPrice) ? minPrice : ""}
            maxPrice={Number.isFinite(maxPrice) ? maxPrice : ""}
            inStock={inStock}
            count={total}
          />
          {products.length ? (
            <>
              <div className="product-grid">
                {products.map((p) => (
                  <ProductCard key={p.id} product={p} />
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
              <h3>No ready-made pieces matched</h3>
              <p className="muted">Try different filters — or let us custom-craft exactly what you have in mind.</p>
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
    </div>
  );
}

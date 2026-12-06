"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatPKR } from "@/lib/store";
import { SearchIcon } from "./Icons";

const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "name", label: "Name: A–Z" },
];

export default function ShopToolbar({
  q,
  sort,
  category,
  minPrice,
  maxPrice,
  inStock,
  count,
  categories = [],
  allCount = 0,
}) {
  const router = useRouter();
  const [term, setTerm] = useState(q);
  const [open, setOpen] = useState(false);

  // Local draft values inside the Filter & Sort drawer
  const [draftSort, setDraftSort] = useState(sort || "newest");
  const [draftCategory, setDraftCategory] = useState(category || "");
  const [draftMin, setDraftMin] = useState(minPrice ? String(minPrice) : "");
  const [draftMax, setDraftMax] = useState(maxPrice ? String(maxPrice) : "");
  const [draftInStock, setDraftInStock] = useState(Boolean(inStock));

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (ev) => {
      if (ev.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function openDrawer() {
    setDraftSort(sort || "newest");
    setDraftCategory(category || "");
    setDraftMin(minPrice ? String(minPrice) : "");
    setDraftMax(maxPrice ? String(maxPrice) : "");
    setDraftInStock(Boolean(inStock));
    setOpen(true);
  }

  function navigateWith(next) {
    const p = new URLSearchParams();
    const merged = {
      q: term,
      sort,
      category,
      minPrice,
      maxPrice,
      inStock,
      ...next,
    };
    if (merged.category) p.set("category", merged.category);
    if (merged.q?.trim()) p.set("q", merged.q.trim());
    if (merged.sort && merged.sort !== "newest") p.set("sort", merged.sort);
    if (merged.minPrice) p.set("minPrice", String(merged.minPrice));
    if (merged.maxPrice) p.set("maxPrice", String(merged.maxPrice));
    if (merged.inStock) p.set("inStock", "1");
    const s = p.toString();
    router.push(s ? `/shop?${s}` : "/shop");
  }

  function applyDrawer(e) {
    e.preventDefault();
    setOpen(false);
    navigateWith({
      category: draftCategory,
      sort: draftSort,
      minPrice: draftMin.trim(),
      maxPrice: draftMax.trim(),
      inStock: draftInStock,
    });
  }

  function resetAllFilters() {
    setOpen(false);
    setDraftSort("newest");
    setDraftMin("");
    setDraftMax("");
    setDraftInStock(false);
    navigateWith({
      sort: "newest",
      minPrice: "",
      maxPrice: "",
      inStock: false,
    });
  }

  const activeFilterCount =
    (minPrice ? 1 : 0) +
    (maxPrice ? 1 : 0) +
    (inStock ? 1 : 0) +
    (sort && sort !== "newest" ? 1 : 0);

  const activeSortLabel = SORT_OPTIONS.find((o) => o.value === sort)?.label;

  return (
    <>
      <div className="shop-toolbar">
        <form
          className="search-form"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            navigateWith({ q: term });
          }}
        >
          <SearchIcon size={18} />
          <input
            className="input"
            id="shop-search"
            type="search"
            placeholder="Search shelves, stands, sculptures, partitions…"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            aria-label="Search products"
          />
        </form>

        <div className="shop-toolbar-right">
          <span className="muted" style={{ fontSize: "0.88rem" }}>
            {count} {count === 1 ? "piece" : "pieces"}
          </span>
          <button
            type="button"
            className={`btn btn-sm shop-filter-btn ${activeFilterCount > 0 ? "btn-brass" : "btn-ghost"}`}
            id="shop-filter-btn"
            aria-expanded={open}
            aria-controls="shop-filter-drawer"
            onClick={openDrawer}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="4" y1="6" x2="20" y2="6" />
              <line x1="7" y1="12" x2="17" y2="12" />
              <line x1="10" y1="18" x2="14" y2="18" />
            </svg>
            <span>Filter &amp; Sort</span>
            {activeFilterCount > 0 && <span className="filter-count-pill">{activeFilterCount}</span>}
          </button>
        </div>
      </div>

      {activeFilterCount > 0 && (
        <div className="active-filter-chips" aria-label="Active filters">
          {sort && sort !== "newest" && activeSortLabel && (
            <button type="button" className="filter-chip" onClick={() => navigateWith({ sort: "newest" })}>
              Sort: {activeSortLabel} ×
            </button>
          )}
          {minPrice && (
            <button type="button" className="filter-chip" onClick={() => navigateWith({ minPrice: "" })}>
              Min {formatPKR(minPrice)} ×
            </button>
          )}
          {maxPrice && (
            <button type="button" className="filter-chip" onClick={() => navigateWith({ maxPrice: "" })}>
              Max {formatPKR(maxPrice)} ×
            </button>
          )}
          {inStock && (
            <button type="button" className="filter-chip" onClick={() => navigateWith({ inStock: false })}>
              In stock only ×
            </button>
          )}
          <button type="button" className="text-btn" style={{ fontSize: "0.82rem" }} onClick={resetAllFilters}>
            Clear filters
          </button>
        </div>
      )}

      {open && (
        <div
          className="drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Filter and sort products"
          onClick={() => setOpen(false)}
        >
          <aside
            id="shop-filter-drawer"
            className="cart-drawer"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="cart-drawer-head">
              <strong>Filter &amp; Sort</strong>
              <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="Close filters">
                ✕
              </button>
            </div>

            <form
              id="shop-filter-form"
              onSubmit={applyDrawer}
              className="cart-drawer-body"
              style={{ gap: "1.35rem" }}
            >
              <div className="filter-drawer-section">
                <h3>Sort by</h3>
                <div style={{ display: "grid", gap: "0.4rem" }} role="radiogroup" aria-label="Sort products">
                  {SORT_OPTIONS.map((opt) => (
                    <label
                      key={opt.value}
                      className={`filter-radio-row ${draftSort === opt.value ? "selected" : ""}`}
                    >
                      <input
                        type="radio"
                        name="sort"
                        value={opt.value}
                        checked={draftSort === opt.value}
                        onChange={() => setDraftSort(opt.value)}
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="filter-drawer-section">
                <h3>Price range (PKR)</h3>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem" }}>
                  <div className="field">
                    <label htmlFor="flt-min">Min (PKR)</label>
                    <input
                      id="flt-min"
                      name="minPrice"
                      type="number"
                      min="0"
                      inputMode="numeric"
                      placeholder="0"
                      className="input"
                      value={draftMin}
                      onChange={(e) => setDraftMin(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="flt-max">Max (PKR)</label>
                    <input
                      id="flt-max"
                      name="maxPrice"
                      type="number"
                      min="0"
                      inputMode="numeric"
                      placeholder="Any"
                      className="input"
                      value={draftMax}
                      onChange={(e) => setDraftMax(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="filter-drawer-section">
                <h3>Availability</h3>
                <label className="checkbox" style={{ fontSize: "0.92rem" }}>
                  <input
                    type="checkbox"
                    checked={draftInStock}
                    onChange={(e) => setDraftInStock(e.target.checked)}
                  />
                  In stock only
                </label>
              </div>

              {categories.length > 0 && (
                <div className="filter-drawer-section">
                  <h3>Category</h3>
                  <div style={{ display: "grid", gap: "0.35rem" }}>
                    <label className={`filter-radio-row ${!draftCategory ? "selected" : ""}`}>
                      <input
                        type="radio"
                        name="category"
                        value=""
                        checked={!draftCategory}
                        onChange={() => setDraftCategory("")}
                      />
                      <span style={{ flex: 1 }}>All products</span>
                      <span className="muted" style={{ fontSize: "0.8rem" }}>{allCount}</span>
                    </label>
                    {categories.map((root) => (
                      <div key={root.id} style={{ display: "grid", gap: "0.3rem" }}>
                        <label className={`filter-radio-row ${draftCategory === root.slug ? "selected" : ""}`}>
                          <input
                            type="radio"
                            name="category"
                            value={root.slug}
                            checked={draftCategory === root.slug}
                            onChange={() => setDraftCategory(root.slug)}
                          />
                          <strong style={{ flex: 1, fontSize: "0.9rem" }}>{root.name}</strong>
                          <span className="muted" style={{ fontSize: "0.8rem" }}>{root.totalProducts}</span>
                        </label>
                        {root.children?.map((ch) => (
                          <label
                            key={ch.id}
                            className={`filter-radio-row ${draftCategory === ch.slug ? "selected" : ""}`}
                            style={{ marginLeft: "1rem" }}
                          >
                            <input
                              type="radio"
                              name="category"
                              value={ch.slug}
                              checked={draftCategory === ch.slug}
                              onChange={() => setDraftCategory(ch.slug)}
                            />
                            <span style={{ flex: 1 }}>{ch.name}</span>
                            <span className="muted" style={{ fontSize: "0.8rem" }}>{ch.count}</span>
                          </label>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </form>

            <div className="cart-drawer-foot" style={{ display: "flex", gap: "0.6rem" }}>
              <button type="button" className="btn btn-ghost" style={{ flex: 1 }} onClick={resetAllFilters}>
                Reset
              </button>
              <button type="submit" form="shop-filter-form" className="btn btn-brass" style={{ flex: 2 }} id="shop-filter-apply">
                Apply filters
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}

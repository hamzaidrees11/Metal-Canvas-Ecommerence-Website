"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatPKR, optimizeImageUrl } from "@/lib/store";
import { fetchJson } from "@/lib/fetch-safe";
import { AVAILABILITY_OPTIONS } from "@/lib/catalog-taxonomy";
import { buildShopUrl } from "./ShopFilterSidebar";
import { SearchIcon } from "./Icons";

const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "name", label: "Name: A–Z" },
];

function toggleArr(arr = [], val) {
  return arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val];
}

export default function ShopToolbar({
  filters,
  facets,
  count,
  categories = [],
  allCount = 0,
  activeCategoryName = "",
}) {
  const router = useRouter();
  const [term, setTerm] = useState(filters.q || "");
  const [open, setOpen] = useState(false);

  // Live smart search suggestions state
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [suggestions, setSuggestions] = useState({ products: [], categories: [] });
  const searchBoxRef = useRef(null);

  // Draft values inside the mobile / slide-over Filter & Sort drawer
  const [draft, setDraft] = useState(() => ({
    sort: filters.sort || "newest",
    category: filters.category || "",
    availability: filters.availability || [],
    materials: filters.materials || [],
    colors: filters.colors || [],
    placement: filters.placement || [],
    rooms: filters.rooms || [],
    sizeBuckets: filters.sizeBuckets || [],
    minPrice: filters.minPrice ? String(filters.minPrice) : "",
    maxPrice: filters.maxPrice ? String(filters.maxPrice) : "",
    inStock: Boolean(filters.inStock),
  }));

  // Lock body scroll & close drawer on ESC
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

  // Close live search suggestions on outside click
  useEffect(() => {
    if (!suggestOpen) return;
    const onDown = (ev) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(ev.target)) {
        setSuggestOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [suggestOpen]);

  // Debounced live smart search fetch (matches hidden Roman Urdu & buyer keywords too)
  useEffect(() => {
    if (!suggestOpen) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSuggestLoading(true);
      const { ok, data } = await fetchJson(`/api/products/search?q=${encodeURIComponent(term.trim())}&limit=6`);
      if (!cancelled) {
        setSuggestLoading(false);
        if (ok && data) {
          setSuggestions({
            products: Array.isArray(data.products) ? data.products : [],
            categories: Array.isArray(data.categories) ? data.categories : [],
          });
        }
      }
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [term, suggestOpen]);

  function openDrawer() {
    setDraft({
      sort: filters.sort || "newest",
      category: filters.category || "",
      availability: filters.availability || [],
      materials: filters.materials || [],
      colors: filters.colors || [],
      placement: filters.placement || [],
      rooms: filters.rooms || [],
      sizeBuckets: filters.sizeBuckets || [],
      minPrice: filters.minPrice ? String(filters.minPrice) : "",
      maxPrice: filters.maxPrice ? String(filters.maxPrice) : "",
      inStock: Boolean(filters.inStock),
    });
    setOpen(true);
  }

  function navigateWith(patch) {
    setSuggestOpen(false);
    router.push(buildShopUrl({ ...filters, q: term, ...patch }));
  }

  function applyDrawer(e) {
    e.preventDefault();
    setOpen(false);
    navigateWith({
      ...draft,
      minPrice: draft.minPrice.trim() || null,
      maxPrice: draft.maxPrice.trim() || null,
    });
  }

  function clearAllFilters() {
    setOpen(false);
    setSuggestOpen(false);
    setTerm("");
    router.push("/shop");
  }

  // Build active filter chips list for one-click removal
  const chips = [];
  if (filters.q) {
    chips.push({ key: "q", label: `Search: “${filters.q}”`, onRemove: () => { setTerm(""); navigateWith({ q: "" }); } });
  }
  if (filters.category) {
    chips.push({
      key: "cat",
      label: `Category: ${activeCategoryName || filters.category}`,
      onRemove: () => navigateWith({ category: "" }),
    });
  }
  for (const a of filters.availability || []) {
    const lbl = AVAILABILITY_OPTIONS.find((o) => o.value === a)?.label || a;
    chips.push({
      key: `avail-${a}`,
      label: lbl,
      onRemove: () => navigateWith({ availability: filters.availability.filter((x) => x !== a) }),
    });
  }
  for (const m of filters.materials || []) {
    chips.push({
      key: `mat-${m}`,
      label: m,
      onRemove: () => navigateWith({ materials: filters.materials.filter((x) => x !== m) }),
    });
  }
  for (const c of filters.colors || []) {
    chips.push({
      key: `col-${c}`,
      label: `Color: ${c}`,
      onRemove: () => navigateWith({ colors: filters.colors.filter((x) => x !== c) }),
    });
  }
  for (const pl of filters.placement || []) {
    chips.push({
      key: `pl-${pl}`,
      label: pl,
      onRemove: () => navigateWith({ placement: filters.placement.filter((x) => x !== pl) }),
    });
  }
  for (const rm of filters.rooms || []) {
    chips.push({
      key: `rm-${rm}`,
      label: rm,
      onRemove: () => navigateWith({ rooms: filters.rooms.filter((x) => x !== rm) }),
    });
  }
  for (const sz of filters.sizeBuckets || []) {
    chips.push({
      key: `sz-${sz}`,
      label: `Size: ${sz}`,
      onRemove: () => navigateWith({ sizeBuckets: filters.sizeBuckets.filter((x) => x !== sz) }),
    });
  }
  if (filters.minPrice) {
    chips.push({
      key: "minPrice",
      label: `Min ${formatPKR(filters.minPrice)}`,
      onRemove: () => navigateWith({ minPrice: null }),
    });
  }
  if (filters.maxPrice) {
    chips.push({
      key: "maxPrice",
      label: `Max ${formatPKR(filters.maxPrice)}`,
      onRemove: () => navigateWith({ maxPrice: null }),
    });
  }
  if (filters.inStock) {
    chips.push({
      key: "inStock",
      label: "In stock only",
      onRemove: () => navigateWith({ inStock: false }),
    });
  }
  if (filters.sort && filters.sort !== "newest") {
    const sortLbl = SORT_OPTIONS.find((o) => o.value === filters.sort)?.label;
    if (sortLbl) {
      chips.push({
        key: "sort",
        label: `Sort: ${sortLbl}`,
        onRemove: () => navigateWith({ sort: "newest" }),
      });
    }
  }

  return (
    <>
      <div className="shop-toolbar">
        <div className="smart-search-wrap" ref={searchBoxRef}>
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
              autoComplete="off"
              placeholder="Search metal shelves, kona shelf, loha rack, display stand…"
              value={term}
              onFocus={() => setSuggestOpen(true)}
              onChange={(e) => {
                setTerm(e.target.value);
                setSuggestOpen(true);
              }}
              aria-label="Search metal products"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={suggestOpen}
              aria-controls="smart-search-dropdown"
            />
          </form>

          {suggestOpen && (
            <div className="smart-search-dropdown" id="smart-search-dropdown" role="listbox">
              {suggestLoading && suggestions.products.length === 0 ? (
                <div className="smart-search-empty">Searching catalog…</div>
              ) : suggestions.products.length > 0 ? (
                <>
                  {suggestions.categories.length > 0 && (
                    <div className="smart-search-cats">
                      {suggestions.categories.map((cat) => (
                        <Link
                          key={cat.slug}
                          href={`/shop?category=${encodeURIComponent(cat.slug)}`}
                          className="smart-search-cat-pill"
                          onClick={() => setSuggestOpen(false)}
                        >
                          {cat.name} <span>({cat.count})</span>
                        </Link>
                      ))}
                    </div>
                  )}
                  <div className="smart-search-list">
                    {suggestions.products.map((p) => (
                      <Link
                        key={p.id}
                        href={`/product/${p.slug}`}
                        className="smart-search-item"
                        onClick={() => setSuggestOpen(false)}
                      >
                        <img src={optimizeImageUrl(p.image, 120)} alt="" loading="lazy" decoding="async" />
                        <div className="smart-search-meta">
                          <strong>{p.name}</strong>
                          <span className="muted" style={{ fontSize: "0.76rem" }}>
                            {p.categoryName}
                            {p.availability === "ready-made" && p.stock > 0 ? " · Ready to Ship" : ""}
                          </span>
                        </div>
                        <div className="smart-search-price">
                          <span>{formatPKR(p.price)}</span>
                          {p.onSale && p.originalPrice && <s>{formatPKR(p.originalPrice)}</s>}
                        </div>
                      </Link>
                    ))}
                  </div>
                  {term.trim() && (
                    <button
                      type="button"
                      className="smart-search-footer-btn"
                      onClick={() => navigateWith({ q: term })}
                    >
                      View all results for “{term.trim()}” →
                    </button>
                  )}
                </>
              ) : (
                <div className="smart-search-empty">
                  <p style={{ margin: "0 0 0.5rem" }}>
                    No products matched <strong>“{term.trim()}”</strong>
                  </p>
                  <Link
                    href="/custom-design"
                    className="btn btn-brass btn-sm"
                    onClick={() => setSuggestOpen(false)}
                  >
                    Request a Custom Order →
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="shop-toolbar-right">
          <span className="muted" style={{ fontSize: "0.88rem", whiteSpace: "nowrap" }}>
            {count} {count === 1 ? "product" : "products"}
          </span>

          <label className="shop-sort-inline" aria-label="Sort products">
            <select
              className="select inline-select"
              value={filters.sort || "newest"}
              onChange={(e) => navigateWith({ sort: e.target.value })}
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className={`btn btn-sm shop-filter-btn ${chips.length > 0 ? "btn-brass" : "btn-ghost"}`}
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
            {chips.length > 0 && <span className="filter-count-pill">{chips.length}</span>}
          </button>
        </div>
      </div>

      {chips.length > 0 && (
        <div className="active-filter-chips" aria-label="Active filters">
          {chips.map((ch) => (
            <button key={ch.key} type="button" className="filter-chip" onClick={ch.onRemove}>
              {ch.label} ×
            </button>
          ))}
          <button
            type="button"
            className="text-btn"
            id="clear-all-filters-btn"
            style={{ fontSize: "0.82rem" }}
            onClick={clearAllFilters}
          >
            Clear All Filters
          </button>
        </div>
      )}

      {/* Slide-over Multi-Faceted Filter & Sort Drawer (mobile primary + quick access everywhere) */}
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
              style={{ gap: "1.25rem" }}
            >
              <div className="filter-drawer-section">
                <h3>Sort by</h3>
                <div style={{ display: "grid", gap: "0.35rem" }} role="radiogroup" aria-label="Sort products">
                  {SORT_OPTIONS.map((opt) => (
                    <label
                      key={opt.value}
                      className={`filter-radio-row ${draft.sort === opt.value ? "selected" : ""}`}
                    >
                      <input
                        type="radio"
                        name="sort"
                        value={opt.value}
                        checked={draft.sort === opt.value}
                        onChange={() => setDraft((d) => ({ ...d, sort: opt.value }))}
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {categories.length > 0 && (
                <div className="filter-drawer-section">
                  <h3>Category</h3>
                  <div style={{ display: "grid", gap: "0.3rem" }}>
                    <label className={`filter-radio-row ${!draft.category ? "selected" : ""}`}>
                      <input
                        type="radio"
                        name="category"
                        value=""
                        checked={!draft.category}
                        onChange={() => setDraft((d) => ({ ...d, category: "" }))}
                      />
                      <span style={{ flex: 1 }}>All Products</span>
                      <span className="muted" style={{ fontSize: "0.8rem" }}>{allCount}</span>
                    </label>
                    {categories.map((root) => (
                      <div key={root.id} style={{ display: "grid", gap: "0.25rem" }}>
                        <label className={`filter-radio-row ${draft.category === root.slug ? "selected" : ""}`}>
                          <input
                            type="radio"
                            name="category"
                            value={root.slug}
                            checked={draft.category === root.slug}
                            onChange={() => setDraft((d) => ({ ...d, category: root.slug }))}
                          />
                          <strong style={{ flex: 1, fontSize: "0.9rem" }}>{root.name}</strong>
                          <span className="muted" style={{ fontSize: "0.8rem" }}>{root.totalProducts}</span>
                        </label>
                        {root.children?.map((ch) => (
                          <label
                            key={ch.id}
                            className={`filter-radio-row ${draft.category === ch.slug ? "selected" : ""}`}
                            style={{ marginLeft: "1rem" }}
                          >
                            <input
                              type="radio"
                              name="category"
                              value={ch.slug}
                              checked={draft.category === ch.slug}
                              onChange={() => setDraft((d) => ({ ...d, category: ch.slug }))}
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

              {facets.availability?.length > 0 && (
                <div className="filter-drawer-section">
                  <h3>Availability</h3>
                  <div style={{ display: "grid", gap: "0.4rem" }}>
                    {facets.availability.map((opt) => (
                      <label key={opt.value} className="filter-check-row">
                        <input
                          type="checkbox"
                          checked={draft.availability.includes(opt.value)}
                          onChange={() => setDraft((d) => ({ ...d, availability: toggleArr(d.availability, opt.value) }))}
                        />
                        <span className="filter-check-label">{opt.label}</span>
                        <span className="filter-opt-count">{opt.count}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {facets.materials?.length > 0 && (
                <div className="filter-drawer-section">
                  <h3>Material</h3>
                  <div style={{ display: "grid", gap: "0.4rem" }}>
                    {facets.materials.map((opt) => (
                      <label key={opt.value} className="filter-check-row">
                        <input
                          type="checkbox"
                          checked={draft.materials.includes(opt.value)}
                          onChange={() => setDraft((d) => ({ ...d, materials: toggleArr(d.materials, opt.value) }))}
                        />
                        <span className="filter-check-label">{opt.label}</span>
                        <span className="filter-opt-count">{opt.count}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {facets.colors?.length > 0 && (
                <div className="filter-drawer-section">
                  <h3>Color / Finish</h3>
                  <div style={{ display: "grid", gap: "0.4rem" }}>
                    {facets.colors.map((opt) => (
                      <label key={opt.value} className="filter-check-row">
                        <input
                          type="checkbox"
                          checked={draft.colors.includes(opt.value)}
                          onChange={() => setDraft((d) => ({ ...d, colors: toggleArr(d.colors, opt.value) }))}
                        />
                        <span className="color-dot" style={{ background: opt.hex }} aria-hidden="true" />
                        <span className="filter-check-label">{opt.label}</span>
                        <span className="filter-opt-count">{opt.count}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {facets.placement?.length > 0 && (
                <div className="filter-drawer-section">
                  <h3>Placement</h3>
                  <div style={{ display: "grid", gap: "0.4rem" }}>
                    {facets.placement.map((opt) => (
                      <label key={opt.value} className="filter-check-row">
                        <input
                          type="checkbox"
                          checked={draft.placement.includes(opt.value)}
                          onChange={() => setDraft((d) => ({ ...d, placement: toggleArr(d.placement, opt.value) }))}
                        />
                        <span className="filter-check-label">{opt.label}</span>
                        <span className="filter-opt-count">{opt.count}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {facets.rooms?.length > 0 && (
                <div className="filter-drawer-section">
                  <h3>Room / Use</h3>
                  <div style={{ display: "grid", gap: "0.4rem" }}>
                    {facets.rooms.map((opt) => (
                      <label key={opt.value} className="filter-check-row">
                        <input
                          type="checkbox"
                          checked={draft.rooms.includes(opt.value)}
                          onChange={() => setDraft((d) => ({ ...d, rooms: toggleArr(d.rooms, opt.value) }))}
                        />
                        <span className="filter-check-label">{opt.label}</span>
                        <span className="filter-opt-count">{opt.count}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {facets.sizeBuckets?.length > 0 && (
                <div className="filter-drawer-section">
                  <h3>Size</h3>
                  <div style={{ display: "grid", gap: "0.4rem" }}>
                    {facets.sizeBuckets.map((opt) => (
                      <label key={opt.value} className="filter-check-row">
                        <input
                          type="checkbox"
                          checked={draft.sizeBuckets.includes(opt.value)}
                          onChange={() => setDraft((d) => ({ ...d, sizeBuckets: toggleArr(d.sizeBuckets, opt.value) }))}
                        />
                        <span className="filter-check-label">{opt.label}</span>
                        <span className="filter-opt-count">{opt.count}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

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
                      value={draft.minPrice}
                      onChange={(e) => setDraft((d) => ({ ...d, minPrice: e.target.value }))}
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
                      value={draft.maxPrice}
                      onChange={(e) => setDraft((d) => ({ ...d, maxPrice: e.target.value }))}
                    />
                  </div>
                </div>
              </div>
            </form>

            <div className="cart-drawer-foot" style={{ display: "flex", gap: "0.6rem" }}>
              <button type="button" className="btn btn-ghost" style={{ flex: 1 }} onClick={clearAllFilters}>
                Clear All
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

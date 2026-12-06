"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatPKR, optimizeImageUrl } from "@/lib/store";
import { fetchJson } from "@/lib/fetch-safe";
import { buildShopUrl } from "@/lib/catalog-taxonomy";
import { SearchIcon } from "./Icons";

const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "name", label: "Name: A–Z" },
];

export default function ShopToolbar({ filters, count }) {
  const router = useRouter();
  const [term, setTerm] = useState(filters.q || "");
  const [open, setOpen] = useState(false);

  // Live smart search suggestions state
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const searchBoxRef = useRef(null);

  // Simple on-demand Sort & Price drawer state
  const [draft, setDraft] = useState(() => ({
    sort: filters.sort || "newest",
    minPrice: filters.minPrice ? String(filters.minPrice) : "",
    maxPrice: filters.maxPrice ? String(filters.maxPrice) : "",
    inStock: Boolean(filters.inStock),
  }));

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

  useEffect(() => {
    if (!suggestOpen) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSuggestLoading(true);
      const { ok, data } = await fetchJson(`/api/products/search?q=${encodeURIComponent(term.trim())}&limit=6`);
      if (!cancelled) {
        setSuggestLoading(false);
        if (ok && data) {
          setSuggestions(Array.isArray(data.products) ? data.products : []);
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
      sort: draft.sort,
      minPrice: draft.minPrice.trim() || null,
      maxPrice: draft.maxPrice.trim() || null,
      inStock: draft.inStock,
    });
  }

  function clearAllFilters() {
    setOpen(false);
    setSuggestOpen(false);
    setTerm("");
    router.push("/shop");
  }

  const chips = [];
  if (filters.q) {
    chips.push({ key: "q", label: `Search: “${filters.q}”`, onRemove: () => { setTerm(""); navigateWith({ q: "" }); } });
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
              placeholder="Search shelves, racks, tables…"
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
              {suggestLoading && suggestions.length === 0 ? (
                <div className="smart-search-empty">Searching…</div>
              ) : suggestions.length > 0 ? (
                <>
                  <div className="smart-search-list">
                    {suggestions.map((p) => (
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
                            {p.availability === "ready-made" && p.stock > 0 ? "Ready-Made · Ready to Ship" : "Made to Order"}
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

          <button
            type="button"
            className={`btn btn-sm shop-filter-btn ${chips.length > 0 ? "btn-brass" : "btn-ghost"}`}
            id="shop-filter-btn"
            aria-expanded={open}
            aria-controls="shop-filter-drawer"
            onClick={openDrawer}
          >
            <span>Sort &amp; Price</span>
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
            Clear All
          </button>
        </div>
      )}

      {open && (
        <div
          className="drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Sort and price filter"
          onClick={() => setOpen(false)}
        >
          <aside
            id="shop-filter-drawer"
            className="cart-drawer"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="cart-drawer-head">
              <strong>Sort &amp; Price</strong>
              <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="Close">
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

              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={draft.inStock}
                  onChange={(e) => setDraft((d) => ({ ...d, inStock: e.target.checked }))}
                />
                In stock only
              </label>
            </form>

            <div className="cart-drawer-foot" style={{ display: "flex", gap: "0.6rem" }}>
              <button type="button" className="btn btn-ghost" style={{ flex: 1 }} onClick={clearAllFilters}>
                Clear All
              </button>
              <button type="submit" form="shop-filter-form" className="btn btn-brass" style={{ flex: 2 }} id="shop-filter-apply">
                Apply
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}

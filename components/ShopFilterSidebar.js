"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

/** Builds a clean shareable /shop query URL from the active multi-facet filter state. */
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

function toggleArrayValue(list = [], value) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

/**
 * Composable Desktop Filter Sidebar (automatically hidden on mobile <= 900px,
 * where ShopToolbar's Filter & Sort slide-over drawer takes over).
 * Only displays categories and filter options matching at least one active product.
 */
export default function ShopFilterSidebar({
  filters,
  facets,
  categories = [],
  allCount = 0,
}) {
  const router = useRouter();
  const [minDraft, setMinDraft] = useState(filters.minPrice ? String(filters.minPrice) : "");
  const [maxDraft, setMaxDraft] = useState(filters.maxPrice ? String(filters.maxPrice) : "");

  function pushNext(patch) {
    router.push(buildShopUrl({ ...filters, ...patch }));
  }

  function applyPrice(e) {
    e.preventDefault();
    pushNext({
      minPrice: minDraft.trim() || null,
      maxPrice: maxDraft.trim() || null,
    });
  }

  function clearAll() {
    setMinDraft("");
    setMaxDraft("");
    router.push("/shop");
  }

  const hasAnyActive =
    Boolean(filters.category) ||
    Boolean(filters.q) ||
    (filters.availability?.length || 0) > 0 ||
    (filters.materials?.length || 0) > 0 ||
    (filters.colors?.length || 0) > 0 ||
    (filters.placement?.length || 0) > 0 ||
    (filters.rooms?.length || 0) > 0 ||
    (filters.sizeBuckets?.length || 0) > 0 ||
    Boolean(filters.minPrice) ||
    Boolean(filters.maxPrice) ||
    Boolean(filters.inStock);

  return (
    <aside className="filters shop-sidebar-desktop" id="shop-filter-sidebar" aria-label="Product filters">
      <div className="sidebar-head">
        <strong>Filters</strong>
        {hasAnyActive && (
          <button type="button" className="text-btn" style={{ fontSize: "0.8rem" }} onClick={clearAll}>
            Clear All
          </button>
        )}
      </div>

      {/* Active Categories & Sub-Categories (Dynamic Visibility: count > 0 only) */}
      {categories.length > 0 && (
        <div className="filter-group">
          <h3>Category</h3>
          <div className="filter-list">
            <button
              type="button"
              className={`filter-opt-btn ${!filters.category ? "selected" : ""}`}
              onClick={() => pushNext({ category: "" })}
            >
              <span>All Products</span>
              <span className="filter-opt-count">{allCount}</span>
            </button>
            {categories.map((root) => (
              <div key={root.id} className="filter-cat-branch">
                <button
                  type="button"
                  className={`filter-opt-btn filter-opt-root ${filters.category === root.slug ? "selected" : ""}`}
                  onClick={() => pushNext({ category: root.slug })}
                >
                  <span>{root.name}</span>
                  <span className="filter-opt-count">{root.totalProducts}</span>
                </button>
                {root.children?.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    className={`filter-opt-btn filter-opt-sub ${filters.category === ch.slug ? "selected" : ""}`}
                    onClick={() => pushNext({ category: ch.slug })}
                  >
                    <span>↳ {ch.name}</span>
                    <span className="filter-opt-count">{ch.count}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Availability */}
      {facets.availability?.length > 0 && (
        <div className="filter-group">
          <h3>Availability</h3>
          <div className="filter-list">
            {facets.availability.map((opt) => (
              <label key={opt.value} className="filter-check-row">
                <input
                  type="checkbox"
                  checked={filters.availability.includes(opt.value)}
                  onChange={() => pushNext({ availability: toggleArrayValue(filters.availability, opt.value) })}
                />
                <span className="filter-check-label">{opt.label}</span>
                <span className="filter-opt-count">{opt.count}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Material */}
      {facets.materials?.length > 0 && (
        <div className="filter-group">
          <h3>Material</h3>
          <div className="filter-list">
            {facets.materials.map((opt) => (
              <label key={opt.value} className="filter-check-row">
                <input
                  type="checkbox"
                  checked={filters.materials.includes(opt.value)}
                  onChange={() => pushNext({ materials: toggleArrayValue(filters.materials, opt.value) })}
                />
                <span className="filter-check-label">{opt.label}</span>
                <span className="filter-opt-count">{opt.count}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Color / Finish */}
      {facets.colors?.length > 0 && (
        <div className="filter-group">
          <h3>Color / Finish</h3>
          <div className="filter-list">
            {facets.colors.map((opt) => (
              <label key={opt.value} className="filter-check-row">
                <input
                  type="checkbox"
                  checked={filters.colors.includes(opt.value)}
                  onChange={() => pushNext({ colors: toggleArrayValue(filters.colors, opt.value) })}
                />
                <span
                  className="color-dot"
                  style={{ background: opt.hex }}
                  aria-hidden="true"
                />
                <span className="filter-check-label">{opt.label}</span>
                <span className="filter-opt-count">{opt.count}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Placement / Mount Type */}
      {facets.placement?.length > 0 && (
        <div className="filter-group">
          <h3>Placement</h3>
          <div className="filter-list">
            {facets.placement.map((opt) => (
              <label key={opt.value} className="filter-check-row">
                <input
                  type="checkbox"
                  checked={filters.placement.includes(opt.value)}
                  onChange={() => pushNext({ placement: toggleArrayValue(filters.placement, opt.value) })}
                />
                <span className="filter-check-label">{opt.label}</span>
                <span className="filter-opt-count">{opt.count}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Room / Use */}
      {facets.rooms?.length > 0 && (
        <div className="filter-group">
          <h3>Room / Use</h3>
          <div className="filter-list">
            {facets.rooms.map((opt) => (
              <label key={opt.value} className="filter-check-row">
                <input
                  type="checkbox"
                  checked={filters.rooms.includes(opt.value)}
                  onChange={() => pushNext({ rooms: toggleArrayValue(filters.rooms, opt.value) })}
                />
                <span className="filter-check-label">{opt.label}</span>
                <span className="filter-opt-count">{opt.count}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Size Bucket */}
      {facets.sizeBuckets?.length > 0 && (
        <div className="filter-group">
          <h3>Size</h3>
          <div className="filter-list">
            {facets.sizeBuckets.map((opt) => (
              <label key={opt.value} className="filter-check-row">
                <input
                  type="checkbox"
                  checked={filters.sizeBuckets.includes(opt.value)}
                  onChange={() => pushNext({ sizeBuckets: toggleArrayValue(filters.sizeBuckets, opt.value) })}
                />
                <span className="filter-check-label">{opt.label}</span>
                <span className="filter-opt-count">{opt.count}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Price Range */}
      <form className="filter-group" onSubmit={applyPrice}>
        <h3>Price (PKR)</h3>
        <div className="sidebar-price-row">
          <input
            type="number"
            min="0"
            inputMode="numeric"
            placeholder="Min"
            className="input"
            aria-label="Minimum price in PKR"
            value={minDraft}
            onChange={(e) => setMinDraft(e.target.value)}
          />
          <input
            type="number"
            min="0"
            inputMode="numeric"
            placeholder="Max"
            className="input"
            aria-label="Maximum price in PKR"
            value={maxDraft}
            onChange={(e) => setMaxDraft(e.target.value)}
          />
        </div>
        <button type="submit" className="btn btn-ghost btn-sm" style={{ width: "100%", marginTop: "0.45rem" }}>
          Apply Price
        </button>
      </form>

      {/* Always-visible Custom Fabrication CTA */}
      <div className="sidebar-custom-cta">
        <strong>Need custom dimensions?</strong>
        <p className="muted" style={{ margin: "0.25rem 0 0.65rem", fontSize: "0.82rem" }}>
          Upload your sketch or photo for a bespoke metal piece.
        </p>
        <Link href="/custom-design" className="btn btn-brass btn-sm" style={{ width: "100%" }}>
          Request Custom Order →
        </Link>
      </div>
    </aside>
  );
}

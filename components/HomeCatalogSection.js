"use client";

import { useState } from "react";
import Link from "next/link";
import ProductCard from "./ProductCard";
import BrowseCategoryMenu from "./BrowseCategoryMenu";

export default function HomeCatalogSection({
  eyebrow = "Featured Pieces",
  heading = "Ready to ship nationwide",
  subCategories = [],
  products = [],
  noTopPadding = true,
  showBrowseCategories = false,
  browseCategories = [],
}) {
  const [activeSlug, setActiveSlug] = useState("");

  const activeCategory = subCategories.find((c) => c.slug === activeSlug) || null;

  const filtered = activeSlug
    ? products.filter(
        (p) => p.category?.slug === activeSlug || p.category?.parentSlug === activeSlug
      )
    : products;

  const visible = filtered.slice(0, 12);
  const catalogHref = activeSlug ? `/shop?category=${encodeURIComponent(activeSlug)}` : "/shop";

  return (
    <section className="section" style={{ paddingTop: noTopPadding ? 0 : undefined }}>
      <div className="container">
        <div className="section-head" style={{ marginBottom: "1rem" }}>
          <div>
            {eyebrow && <span className="eyebrow">{eyebrow}</span>}
            <h2>{heading}</h2>
          </div>
          <Link href={catalogHref} className="link">
            {activeCategory ? `View all ${activeCategory.name}` : "See full catalog"}
          </Link>
        </div>

        {subCategories.length > 0 && (
          <div
            className="shop-cat-bar"
            id="home-subcat-bar"
            role="tablist"
            aria-label="Filter products by Ready Made sub-category"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!activeSlug}
              id="home-cat-all"
              className={`shop-cat-pill ${!activeSlug ? "active" : ""}`}
              onClick={() => setActiveSlug("")}
            >
              All <span>{products.length}</span>
            </button>
            {subCategories.map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={activeSlug === c.slug}
                id={`home-cat-${c.slug}`}
                className={`shop-cat-pill ${activeSlug === c.slug ? "active" : ""}`}
                onClick={() => setActiveSlug(c.slug)}
              >
                {c.name} <span>{c.count}</span>
              </button>
            ))}
          </div>
        )}

        {showBrowseCategories && (
          <div className="products-browse-bar">
            <BrowseCategoryMenu categories={browseCategories} />
          </div>
        )}

        {visible.length > 0 ? (
          <>
            <div className="product-grid">
              {visible.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
            {filtered.length > visible.length && (
              <div style={{ marginTop: "1.75rem", textAlign: "center" }}>
                <Link href={catalogHref} className="btn btn-ghost btn-sm">
                  View all {filtered.length} pieces →
                </Link>
              </div>
            )}
          </>
        ) : (
          <div className="empty">
            <h3>No pieces in {activeCategory?.name || "this category"} yet</h3>
            <p className="muted">Try another sub-category filter or request a bespoke piece in our Custom Design Studio.</p>
            <div style={{ display: "flex", gap: "0.6rem", justifyContent: "center", flexWrap: "wrap" }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setActiveSlug("")}>
                Show all pieces
              </button>
              <Link href="/custom-design" className="btn btn-brass btn-sm">
                Order a custom design
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

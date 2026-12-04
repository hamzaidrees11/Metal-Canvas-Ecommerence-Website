"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SearchIcon } from "./Icons";

export default function ShopToolbar({ q, sort, category, minPrice, maxPrice, inStock, count }) {
  const router = useRouter();
  const [term, setTerm] = useState(q);

  function go(next) {
    const p = new URLSearchParams();
    const merged = { q: term, sort, category, minPrice, maxPrice, inStock, ...next };
    if (merged.category) p.set("category", merged.category);
    if (merged.q?.trim()) p.set("q", merged.q.trim());
    if (merged.sort && merged.sort !== "newest") p.set("sort", merged.sort);
    if (merged.minPrice) p.set("minPrice", String(merged.minPrice));
    if (merged.maxPrice) p.set("maxPrice", String(merged.maxPrice));
    if (merged.inStock) p.set("inStock", "1");
    const s = p.toString();
    router.push(s ? `/shop?${s}` : "/shop");
  }

  return (
    <div className="shop-toolbar">
      <form
        className="search-form"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go({ q: term });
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
      <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
        <span className="muted" style={{ fontSize: "0.88rem" }}>
          {count} {count === 1 ? "piece" : "pieces"}
        </span>
        <select
          className="select sort-select"
          id="shop-sort"
          value={sort}
          onChange={(e) => go({ sort: e.target.value })}
          aria-label="Sort products"
        >
          <option value="newest">Newest first</option>
          <option value="price-asc">Price: low to high</option>
          <option value="price-desc">Price: high to low</option>
          <option value="name">Name A–Z</option>
        </select>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useWishlist } from "@/components/WishlistProvider";
import { useCart } from "@/components/CartProvider";
import { formatPKR, optimizeImageUrl } from "@/lib/store";

export default function WishlistPage() {
  const { items, ready, remove } = useWishlist();
  const { add } = useCart();

  if (!ready) return <div className="container" style={{ minHeight: "50vh" }} />;

  return (
    <div className="container" style={{ paddingBottom: "3rem" }}>
      <header className="page-head">
        <span className="eyebrow">Saved pieces</span>
        <h1 style={{ marginTop: "0.5rem" }}>Your wishlist ({items.length})</h1>
      </header>

      {items.length === 0 ? (
        <div className="empty">
          <h3>Your wishlist is empty</h3>
          <p className="muted">Tap the heart icon on any artwork to save it for later.</p>
          <Link href="/shop" className="btn">
            Explore the shop
          </Link>
        </div>
      ) : (
        <div className="product-grid">
          {items.map((p) => {
            const onSale = Boolean(p.comparePrice && p.comparePrice > p.price);
            const off = onSale ? Math.round((1 - p.price / p.comparePrice) * 100) : 0;
            return (
              <article className="product-card" key={p.id}>
                <div className="product-media">
                  <Link href={`/product/${p.slug}`}>
                    <img src={optimizeImageUrl(p.image, 560)} alt={p.name} loading="lazy" decoding="async" />
                  </Link>
                  {onSale && (
                    <div className="product-tags">
                      <span className="tag tag-sale">−{off}%</span>
                    </div>
                  )}
                </div>
                <div className="product-body">
                  <h3 className="product-name">
                    <Link href={`/product/${p.slug}`}>{p.name}</Link>
                  </h3>
                  <div className="product-foot" style={{ gap: "0.5rem", flexWrap: "wrap" }}>
                    <span className="price">
                      <span>{formatPKR(p.price)}</span>
                      {onSale && (
                        <s className="price-original" aria-label={`Original price ${formatPKR(p.comparePrice)}`}>
                          {formatPKR(p.comparePrice)}
                        </s>
                      )}
                    </span>
                    <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="btn btn-brass btn-sm"
                        onClick={() => {
                          add(p, 1);
                        }}
                      >
                        Add to Cart
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => remove(p.id)}>
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

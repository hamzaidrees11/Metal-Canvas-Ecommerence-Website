"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useCart } from "@/components/CartProvider";
import { formatPKR, optimizeImageUrl } from "@/lib/store";

export default function CartPage() {
  const { items, ready, subtotal, shipping, shippingThreshold, total, update, remove, syncWithServer } = useCart();
  const [syncNotice, setSyncNotice] = useState("");

  useEffect(() => {
    if (!ready) return;
    let active = true;
    syncWithServer().then((res) => {
      if (!active || !res.changed) return;
      if (res.removed?.length) {
        setSyncNotice(`Some items were updated or removed due to live availability: ${res.removed.join(", ")}.`);
      } else {
        setSyncNotice("Cart prices & stock were refreshed to match current availability.");
      }
    });
    return () => {
      active = false;
    };
  }, [ready, syncWithServer]);

  const remaining = Math.max(0, shippingThreshold - subtotal);
  const progress = shippingThreshold > 0 ? Math.min(100, (subtotal / shippingThreshold) * 100) : 100;

  if (!ready) return <div className="container" style={{ minHeight: "50vh" }} />;

  return (
    <div className="container">
      <header className="page-head">
        <span className="eyebrow">Your cart</span>
        <h1 style={{ marginTop: "0.5rem" }}>Shopping cart</h1>
      </header>

      {syncNotice && (
        <div className="alert alert-info" role="status" style={{ marginBottom: "1.25rem" }}>
          {syncNotice}
        </div>
      )}

      {items.length === 0 ? (
        <div className="empty">
          <h3>Your cart is empty</h3>
          <p className="muted">Discover handcrafted pieces for every wall in your home.</p>
          <Link href="/shop" className="btn" id="cart-empty-shop">
            Browse the shop
          </Link>
        </div>
      ) : (
        <div className="cart-layout">
          <div className="cart-lines">
            {items.map((i) => (
              <div className="cart-line" key={i.key}>
                <Link href={`/product/${i.slug}`}>
                  <img src={optimizeImageUrl(i.image, 240)} alt={i.name} loading="lazy" decoding="async" />
                </Link>
                <div>
                  <h3>
                    <Link href={`/product/${i.slug}`}>{i.name}</Link>
                  </h3>
                  {i.variantLabel && (
                    <div className="muted" style={{ fontSize: "0.84rem" }}>
                      Option: <strong>{i.variantLabel}</strong>
                    </div>
                  )}
                  {i.customText && (
                    <div className="muted" style={{ fontSize: "0.82rem", marginTop: "0.2rem" }}>
                      Custom text: “{i.customText}”
                    </div>
                  )}
                  {i.customImage && (
                    <div className="muted" style={{ fontSize: "0.82rem", marginTop: "0.2rem" }}>
                      Custom artwork attached ✓
                    </div>
                  )}
                  <span className="muted" style={{ fontSize: "0.88rem" }}>
                    {formatPKR(i.price)} each
                  </span>
                  <div className="cart-line-actions">
                    <div className="qty qty-sm">
                      <button onClick={() => update(i.key, i.quantity - 1)} aria-label="Decrease" id={`cart-dec-${i.id}`}>
                        −
                      </button>
                      <span>{i.quantity}</span>
                      <button
                        onClick={() => update(i.key, i.quantity + 1)}
                        disabled={i.quantity >= (i.stock ?? 20)}
                        aria-label="Increase"
                        id={`cart-inc-${i.id}`}
                      >
                        +
                      </button>
                    </div>
                    <button className="text-btn" onClick={() => remove(i.key)} id={`cart-remove-${i.id}`}>
                      Remove
                    </button>
                  </div>
                </div>
                <span className="price">{formatPKR(i.price * i.quantity)}</span>
              </div>
            ))}
          </div>

          <aside className="panel summary">
            <h2 style={{ fontSize: "1.4rem" }}>Order summary</h2>
            <div className="summary-row">
              <span>Subtotal</span>
              <span>{formatPKR(subtotal)}</span>
            </div>
            <div className="summary-row">
              <span>Delivery</span>
              <span>{shipping === 0 ? "Free" : formatPKR(shipping)}</span>
            </div>
            <div className="ship-meter">
              {remaining > 0 ? (
                <>Add {formatPKR(remaining)} more for free delivery</>
              ) : (
                <>You&apos;ve unlocked free delivery 🎉</>
              )}
              <div className="ship-meter-bar">
                <span style={{ width: `${progress}%` }} />
              </div>
            </div>
            <div className="summary-row summary-total">
              <span>Total</span>
              <span>{formatPKR(total)}</span>
            </div>
            <Link href="/checkout" className="btn btn-brass btn-block" style={{ marginTop: "1.25rem" }} id="cart-checkout">
              Proceed to checkout
            </Link>
            <Link href="/shop" className="btn btn-ghost btn-block" style={{ marginTop: "0.6rem" }}>
              Continue shopping
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}

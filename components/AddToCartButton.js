"use client";

import { useState } from "react";
import { useCart, cartKeyFor } from "./CartProvider";

/** Quick-add button (compact for Shop/Home product cards) or full quantity selector + Add to Cart. */
export default function AddToCartButton({ product, compact = false }) {
  const { add, items, openDrawer } = useCart();
  const [qty, setQty] = useState(1);

  const itemKey = cartKeyFor({
    id: product.id,
    variantLabel: product.variantLabel || null,
    customText: product.customText || "",
    customImage: product.customImage || "",
  });
  const inCart = items.find((i) => i.key === itemKey || i.id === product.id)?.quantity ?? 0;
  const stock = Number(product.stock ?? 0);
  const available = Math.max(0, stock - inCart);
  const soldOut = stock <= 0;

  if (compact) {
    return (
      <button
        type="button"
        className="btn btn-brass btn-sm add-btn"
        id={`add-to-cart-${product.id}`}
        disabled={soldOut || available === 0}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          add(product, 1);
        }}
      >
        {soldOut
          ? "Sold out"
          : available === 0
          ? `In Cart (${inCart})`
          : inCart > 0
          ? `Add to Cart (${inCart})`
          : "Add to Cart"}
      </button>
    );
  }

  return (
    <div className="buy-row">
      <div className="qty" aria-label="Quantity">
        <button id="qty-decrease" type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="Decrease">
          −
        </button>
        <span>{qty}</span>
        <button
          id="qty-increase"
          type="button"
          onClick={() => setQty((q) => Math.min(available || 1, q + 1))}
          disabled={qty >= available}
          aria-label="Increase"
        >
          +
        </button>
      </div>
      <button
        type="button"
        className="btn btn-brass"
        id="add-to-cart"
        disabled={soldOut || available === 0}
        onClick={() => {
          add(product, qty);
          setQty(1);
        }}
      >
        {soldOut ? "Sold out" : available === 0 ? "Max in Cart" : "Add to Cart"}
      </button>
      {items.length > 0 && (
        <button type="button" className="btn btn-ghost" id="view-cart-btn" onClick={openDrawer}>
          View Cart &amp; Checkout →
        </button>
      )}
    </div>
  );
}

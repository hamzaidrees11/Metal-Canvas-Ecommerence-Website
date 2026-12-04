"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "./CartProvider";

/** Quick-add button (compact) or full quantity selector + add / buy now (product page). */
export default function AddToCartButton({ product, compact = false }) {
  const { add, items } = useCart();
  const router = useRouter();
  const [qty, setQty] = useState(1);
  const inCart = items.find((i) => i.id === product.id)?.quantity ?? 0;
  const available = Math.max(0, product.stock - inCart);
  const soldOut = product.stock <= 0;

  if (compact) {
    return (
      <button
        className="btn btn-sm add-btn"
        id={`add-to-cart-${product.id}`}
        disabled={soldOut || available === 0}
        onClick={() => add(product, 1)}
      >
        {soldOut ? "Sold out" : available === 0 ? "In cart" : "Add"}
      </button>
    );
  }

  return (
    <div className="buy-row">
      <div className="qty" aria-label="Quantity">
        <button id="qty-decrease" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="Decrease">
          −
        </button>
        <span>{qty}</span>
        <button
          id="qty-increase"
          onClick={() => setQty((q) => Math.min(available || 1, q + 1))}
          disabled={qty >= available}
          aria-label="Increase"
        >
          +
        </button>
      </div>
      <button
        className="btn"
        id="add-to-cart"
        disabled={soldOut || available === 0}
        onClick={() => {
          add(product, qty);
          setQty(1);
        }}
      >
        {soldOut ? "Sold out" : available === 0 ? "Max quantity in cart" : "Add to cart"}
      </button>
      <button
        className="btn btn-brass"
        id="buy-now"
        disabled={soldOut || available === 0}
        onClick={() => {
          add(product, qty);
          router.push("/checkout");
        }}
      >
        Buy now
      </button>
    </div>
  );
}

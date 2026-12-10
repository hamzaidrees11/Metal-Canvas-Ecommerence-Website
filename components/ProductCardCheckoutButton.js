"use client";

import Link from "next/link";
import { useCart, cartKeyFor } from "./CartProvider";

/** Renders a Checkout button on a product card ONLY once that product has been added to the cart. */
export default function ProductCardCheckoutButton({ productId, variantLabel = null }) {
  const { items, ready } = useCart();
  if (!ready) return null;

  const key = cartKeyFor({
    id: productId,
    variantLabel: variantLabel || null,
    customText: "",
    customImage: "",
  });
  const inCart = items.some((i) => i.key === key || i.id === productId);
  if (!inCart) return null;

  return (
    <Link
      href="/checkout"
      className="btn btn-sm card-checkout-btn"
      id={`card-checkout-${productId}`}
      onClick={(e) => e.stopPropagation()}
    >
      Checkout →
    </Link>
  );
}

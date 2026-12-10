"use client";

import { useWishlist } from "./WishlistProvider";
import { HeartIcon } from "./Icons";

export default function WishlistButton({ product, variant = "fab" }) {
  const { ready, has, toggle } = useWishlist();
  const active = ready && has(product.id);

  if (variant === "card") {
    return (
      <button
        type="button"
        className={`btn btn-ghost btn-sm card-wish-btn ${active ? "active" : ""}`}
        id={`add-to-wishlist-${product.id}`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggle(product);
        }}
        aria-pressed={active}
        aria-label={active ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
      >
        <HeartIcon size={15} />
        <span>{active ? "In Wishlist" : "Add to Wishlist"}</span>
      </button>
    );
  }

  if (variant === "button") {
    return (
      <button
        type="button"
        className={`btn btn-ghost pdp-wish-btn ${active ? "active" : ""}`}
        id="add-to-wishlist"
        onClick={() => toggle(product)}
        aria-pressed={active}
        aria-label={active ? "Remove from wishlist" : "Add to wishlist"}
      >
        <HeartIcon size={18} />
        <span>{active ? "In Wishlist" : "Add to Wishlist"}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      className={`wish-fab ${active ? "active" : ""}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle(product);
      }}
      aria-pressed={active}
      aria-label={active ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
    >
      <HeartIcon size={17} />
    </button>
  );
}

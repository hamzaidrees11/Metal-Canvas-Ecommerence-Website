"use client";

import { useWishlist } from "./WishlistProvider";
import { HeartIcon } from "./Icons";

export default function WishlistButton({ product, variant = "fab" }) {
  const { ready, has, toggle } = useWishlist();
  const active = ready && has(product.id);

  if (variant === "button") {
    return (
      <button
        type="button"
        className={`btn btn-ghost pdp-wish-btn ${active ? "active" : ""}`}
        onClick={() => toggle(product)}
        aria-pressed={active}
        aria-label={active ? "Remove from wishlist" : "Save to wishlist"}
      >
        <HeartIcon size={18} />
        {active ? "Saved" : "Save"}
      </button>
    );
  }

  return (
    <button
      type="button"
      className={`wish-fab ${active ? "active" : ""}`}
      onClick={(e) => {
        e.preventDefault();
        toggle(product);
      }}
      aria-pressed={active}
      aria-label={active ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
    >
      <HeartIcon size={17} />
    </button>
  );
}

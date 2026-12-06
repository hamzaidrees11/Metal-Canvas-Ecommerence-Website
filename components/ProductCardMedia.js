"use client";

import { useState } from "react";
import Link from "next/link";
import { optimizeImageUrl } from "@/lib/store";

/**
 * Renders the primary product card image immediately and defers loading the secondary
 * hover photo until a pointer hover/focus occurs, cutting initial image downloads in half
 * on mobile and desktop catalog grids.
 */
export default function ProductCardMedia({ slug, name, primaryImage, secondaryImage, priority = false }) {
  const [revealSecondary, setRevealSecondary] = useState(false);

  const triggerSecondary = (e) => {
    if (!secondaryImage || revealSecondary) return;
    if (e?.pointerType === "touch") return;
    setRevealSecondary(true);
  };

  return (
    <Link
      href={`/product/${slug}`}
      className="product-media-link"
      onPointerEnter={triggerSecondary}
      onFocus={triggerSecondary}
    >
      <img
        src={optimizeImageUrl(primaryImage, 640)}
        alt={name}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        decoding="async"
      />
      {secondaryImage && revealSecondary && (
        <img
          className="product-media-secondary"
          src={optimizeImageUrl(secondaryImage, 640)}
          alt=""
          loading="lazy"
          decoding="async"
          aria-hidden="true"
        />
      )}
    </Link>
  );
}

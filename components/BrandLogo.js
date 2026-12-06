import { isSafeMediaUrl, optimizeImageUrl } from "@/lib/store";
import { LogoMark } from "./Icons";

/**
 * Renders either the Admin-uploaded custom website logo or the built-in Metal Canvas monogram.
 * Safely validates URLs, optimizes Cloudinary PNG/WebP/JPG delivery, and scales cleanly.
 */
export default function BrandLogo({ brand = null, storeName = "Metal Canvas", maxHeight = null }) {
  const rawUrl = typeof brand?.logoUrl === "string" ? brand.logoUrl.trim() : "";
  const hasCustomLogo = Boolean(rawUrl && isSafeMediaUrl(rawUrl));
  const rawH = Number(brand?.logoHeight || 36);
  const clampedH = Number.isFinite(rawH) ? Math.max(24, Math.min(64, Math.round(rawH))) : 36;
  const height = maxHeight ? Math.min(clampedH, maxHeight) : clampedH;
  const showName = !hasCustomLogo || brand?.showNameWithLogo !== false;

  return (
    <>
      {hasCustomLogo ? (
        <img
          src={optimizeImageUrl(rawUrl, 400)}
          alt={showName ? "" : storeName}
          className="brand-logo-img"
          style={{ height: `${height}px` }}
          decoding="async"
        />
      ) : (
        <span className="logo-mark">
          <LogoMark />
        </span>
      )}
      {showName && <span>{storeName}</span>}
    </>
  );
}

import { isSafeMediaUrl, optimizeImageUrl } from "@/lib/store";
import { LogoMark } from "./Icons";

const VALID_SHAPES = ["none", "circle", "rounded", "pill", "square"];
const VALID_BGS = ["transparent", "dark", "light", "brass"];
const VALID_BORDERS = ["none", "subtle", "brass", "ink"];

/**
 * Renders either the Admin-uploaded custom website logo or the built-in Metal Canvas monogram,
 * with full Admin-customizable shape (Round Circle, Rounded Box, Pill, Square, Freeform),
 * background, border ring, image fit, inner padding, drop shadow, height, and optional tagline.
 */
export default function BrandLogo({ brand = null, storeName = "Metal Canvas", maxHeight = null }) {
  const rawUrl = typeof brand?.logoUrl === "string" ? brand.logoUrl.trim() : "";
  const hasCustomLogo = Boolean(rawUrl && isSafeMediaUrl(rawUrl));

  const rawH = Number(brand?.logoHeight ?? 38);
  const clampedH = Number.isFinite(rawH) ? Math.max(24, Math.min(68, Math.round(rawH))) : 38;
  const height = maxHeight ? Math.min(clampedH, maxHeight) : clampedH;

  const shape = VALID_SHAPES.includes(brand?.logoShape) ? brand.logoShape : "none";
  const bg = VALID_BGS.includes(brand?.logoBg) ? brand.logoBg : "transparent";
  const border = VALID_BORDERS.includes(brand?.logoBorder) ? brand.logoBorder : "none";
  const fit = brand?.logoFit === "cover" ? "cover" : "contain";
  const rawPad = Number(brand?.logoPadding ?? 4);
  const padding = Number.isFinite(rawPad) ? Math.max(0, Math.min(14, Math.round(rawPad))) : 4;
  const shadow = Boolean(brand?.logoShadow);
  const showName = !hasCustomLogo || brand?.showNameWithLogo !== false;
  const tagline = typeof brand?.logoTagline === "string" ? brand.logoTagline.trim() : "";

  const isBoxed = shape !== "none" || bg !== "transparent" || border !== "none" || shadow;

  let markNode;
  if (hasCustomLogo) {
    if (isBoxed) {
      const boxStyle = {
        height: `${height}px`,
        ...(shape === "circle" ? { width: `${height}px` } : {}),
        ...(shape === "pill"
          ? { padding: `${padding}px ${Math.max(10, Math.round(padding * 1.8))}px` }
          : { padding: `${padding}px` }),
      };
      const cls = [
        "brand-logo-box",
        `brand-logo-shape-${shape}`,
        `brand-logo-bg-${bg}`,
        `brand-logo-border-${border}`,
        shadow ? "brand-logo-shadow" : "",
      ]
        .filter(Boolean)
        .join(" ");

      markNode = (
        <span className={cls} style={boxStyle}>
          <img
            src={optimizeImageUrl(rawUrl, 400)}
            alt={showName ? "" : storeName}
            className="brand-logo-box-img"
            style={{ objectFit: fit }}
            decoding="async"
          />
        </span>
      );
    } else {
      markNode = (
        <img
          src={optimizeImageUrl(rawUrl, 400)}
          alt={showName ? "" : storeName}
          className="brand-logo-img"
          style={{ height: `${height}px`, objectFit: fit }}
          decoding="async"
        />
      );
    }
  } else {
    const defaultShapeClass =
      shape === "circle"
        ? "brand-logo-shape-circle"
        : shape === "square"
        ? "brand-logo-shape-square"
        : shape === "pill"
        ? "brand-logo-shape-pill"
        : "";
    const defaultBgClass = bg !== "transparent" ? `brand-logo-bg-${bg}` : "";
    const defaultBorderClass = border !== "none" ? `brand-logo-border-${border}` : "";
    const cls = ["logo-mark", defaultShapeClass, defaultBgClass, defaultBorderClass, shadow ? "brand-logo-shadow" : ""]
      .filter(Boolean)
      .join(" ");
    const markSize = Math.min(Math.max(30, height), 48);
    markNode = (
      <span className={cls} style={{ width: `${markSize}px`, height: `${markSize}px` }}>
        <LogoMark size={Math.round(markSize * 0.54)} />
      </span>
    );
  }

  return (
    <>
      {markNode}
      {showName && (
        <span className="brand-logo-text">
          <span>{storeName}</span>
          {tagline && <small className="brand-logo-tagline">{tagline}</small>}
        </span>
      )}
    </>
  );
}

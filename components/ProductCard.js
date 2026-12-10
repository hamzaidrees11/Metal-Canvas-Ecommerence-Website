import Link from "next/link";
import { formatPKR, parseProductImages, parseProductVariants, parseProductVideos, resolveProductPricing } from "@/lib/store";
import { getProductColorSwatches, resolveProductAvailability } from "@/lib/catalog-taxonomy";
import AddToCartButton from "./AddToCartButton";
import ProductCardCheckoutButton from "./ProductCardCheckoutButton";
import ProductCardMedia from "./ProductCardMedia";
import WishlistButton from "./WishlistButton";

export default function ProductCard({ product, priority = false }) {
  const allImages = parseProductImages(product);
  const allVideos = parseProductVideos(product);
  const primaryImage = allImages[0] || product.image;
  const secondaryImage = allImages[1] || null;
  const variants = parseProductVariants(product.variants);
  const defaultVariant = variants.length > 0 ? variants.find((v) => v.stock > 0) || variants[0] : null;
  const pricing = resolveProductPricing(product);
  const displayPrice = pricing.price;
  const originalPrice = pricing.originalPrice;
  const onSale = pricing.onSale;
  const off = pricing.discountPercent;
  const effectiveStock = defaultVariant ? defaultVariant.stock : product.stock;
  const soldOut = effectiveStock <= 0;
  const availability = resolveProductAvailability(product);
  const readyToShip = availability === "ready-made" && !soldOut;
  const swatches = getProductColorSwatches(product);

  const reviews = Array.isArray(product.reviews) ? product.reviews : [];
  const avgRating =
    reviews.length > 0 ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1) : null;

  const cartPayload = {
    id: product.id,
    slug: product.slug,
    name: product.name,
    price: defaultVariant ? defaultVariant.price : product.price,
    image: defaultVariant?.image || product.image,
    stock: effectiveStock,
    allowCod: Boolean(product.allowCod),
    variantLabel: defaultVariant ? defaultVariant.label : null,
  };

  const wishlistPayload = {
    id: product.id,
    slug: product.slug,
    name: product.name,
    price: displayPrice,
    comparePrice: originalPrice,
    image: product.image,
    stock: effectiveStock,
    allowCod: Boolean(product.allowCod),
  };

  return (
    <article className="product-card">
      <div className="product-media">
        <ProductCardMedia
          slug={product.slug}
          name={product.name}
          primaryImage={primaryImage}
          secondaryImage={secondaryImage}
          priority={priority}
        />
        <div className="product-tags">
          {onSale && <span className="tag tag-sale">−{off}%</span>}
          {readyToShip && <span className="tag tag-ready">Ready to Ship</span>}
          {!readyToShip && !soldOut && availability === "made-to-order" && (
            <span className="tag tag-mto">Made to Order</span>
          )}
          {product.customizable && <span className="tag">Custom</span>}
          {soldOut && <span className="tag">Sold out</span>}
        </div>
        {(allImages.length > 1 || allVideos.length > 0) && (
          <span className="product-photo-count" aria-label={`${allImages.length} photos${allVideos.length ? ` and ${allVideos.length} video` : ""} available`}>
            {allVideos.length > 0 ? "▶ Video" : ""}
            {allVideos.length > 0 && allImages.length > 1 ? " · " : ""}
            {allImages.length > 1 ? `${allImages.length} photos` : ""}
          </span>
        )}
      </div>
      <div className="product-body">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
          <span className="product-cat">{availability === "ready-made" ? "Ready-Made" : "Made to Order"}</span>
          {avgRating && (
            <span className="rating-inline" aria-label={`Rated ${avgRating} out of 5`}>
              <span className="stars">★</span> {avgRating} ({reviews.length})
            </span>
          )}
        </div>
        <h3 className="product-name">
          <Link href={`/product/${product.slug}`} id={`product-link-${product.id}`}>
            {product.name}
          </Link>
        </h3>
        {swatches.length > 0 && (
          <div className="card-swatches" aria-label={`Available finishes: ${swatches.map((s) => s.label).join(", ")}`}>
            {swatches.slice(0, 5).map((sw) => (
              <span
                key={sw.label}
                className="card-swatch-dot"
                style={{ background: sw.hex }}
                title={`${sw.label} (${sw.availability === "ready-made" ? "Ready to Ship" : "Made to Order"})`}
              />
            ))}
            {swatches.length > 5 && <span className="card-swatch-more">+{swatches.length - 5}</span>}
          </div>
        )}
        <div className="product-foot">
          <span className="price">
            <span>{pricing.hasMultiplePrices ? `From ${formatPKR(displayPrice)}` : formatPKR(displayPrice)}</span>
            {onSale && (
              <s className="price-original" aria-label={`Original price ${formatPKR(originalPrice)}`}>
                {formatPKR(originalPrice)}
              </s>
            )}
          </span>
        </div>
        <div className="product-card-actions">
          <AddToCartButton product={cartPayload} compact />
          <WishlistButton product={wishlistPayload} variant="card" />
          <ProductCardCheckoutButton productId={product.id} variantLabel={cartPayload.variantLabel} />
        </div>
      </div>
    </article>
  );
}

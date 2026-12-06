import Link from "next/link";
import { formatPKR, parseProductImages, parseProductVariants, parseProductVideos, resolveProductPricing } from "@/lib/store";
import AddToCartButton from "./AddToCartButton";
import ProductCardMedia from "./ProductCardMedia";
import WishlistButton from "./WishlistButton";

export default function ProductCard({ product, priority = false }) {
  const allImages = parseProductImages(product);
  const allVideos = parseProductVideos(product);
  const primaryImage = allImages[0] || product.image;
  const secondaryImage = allImages[1] || null;
  const variants = parseProductVariants(product.variants);
  const pricing = resolveProductPricing(product);
  const displayPrice = pricing.price;
  const originalPrice = pricing.originalPrice;
  const onSale = pricing.onSale;
  const off = pricing.discountPercent;
  const soldOut = product.stock <= 0;

  const reviews = Array.isArray(product.reviews) ? product.reviews : [];
  const avgRating =
    reviews.length > 0 ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1) : null;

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
        <WishlistButton
          product={{
            id: product.id,
            slug: product.slug,
            name: product.name,
            price: displayPrice,
            comparePrice: originalPrice,
            image: product.image,
            stock: product.stock,
          }}
        />
      </div>
      <div className="product-body">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
          {product.category && <span className="product-cat">{product.category.name}</span>}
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
        <div className="product-foot">
          <span className="price">
            <span>{pricing.hasMultiplePrices ? `From ${formatPKR(displayPrice)}` : formatPKR(displayPrice)}</span>
            {onSale && (
              <s className="price-original" aria-label={`Original price ${formatPKR(originalPrice)}`}>
                {formatPKR(originalPrice)}
              </s>
            )}
          </span>
          {variants.length > 0 || product.customizable ? (
            <Link href={`/product/${product.slug}`} className="btn btn-sm add-btn">
              {soldOut ? "Sold out" : "Options"}
            </Link>
          ) : (
            <AddToCartButton
              product={{
                id: product.id,
                slug: product.slug,
                name: product.name,
                price: product.price,
                image: product.image,
                stock: product.stock,
                allowCod: Boolean(product.allowCod),
              }}
              compact
            />
          )}
        </div>
      </div>
    </article>
  );
}

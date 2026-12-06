import Link from "next/link";
import { formatPKR, optimizeImageUrl, parseProductImages, parseProductVariants, parseProductVideos } from "@/lib/store";
import AddToCartButton from "./AddToCartButton";
import WishlistButton from "./WishlistButton";

export default function ProductCard({ product }) {
  const allImages = parseProductImages(product);
  const allVideos = parseProductVideos(product);
  const primaryImage = allImages[0] || product.image;
  const secondaryImage = allImages[1] || null;
  const variants = parseProductVariants(product.variants);
  const displayPrice = variants.length > 0 ? Math.min(...variants.map((v) => v.price)) : product.price;
  const onSale = product.comparePrice && product.comparePrice > product.price;
  const off = onSale ? Math.round((1 - product.price / product.comparePrice) * 100) : 0;
  const soldOut = product.stock <= 0;

  const reviews = Array.isArray(product.reviews) ? product.reviews : [];
  const avgRating =
    reviews.length > 0 ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1) : null;

  return (
    <article className="product-card">
      <div className="product-media">
        <Link href={`/product/${product.slug}`}>
          <img src={optimizeImageUrl(primaryImage, 640)} alt={product.name} loading="lazy" decoding="async" />
          {secondaryImage && (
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
            comparePrice: product.comparePrice,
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
            {variants.length > 1 ? `From ${formatPKR(displayPrice)}` : formatPKR(displayPrice)}
            {onSale && variants.length <= 1 && <s>{formatPKR(product.comparePrice)}</s>}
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
              }}
              compact
            />
          )}
        </div>
      </div>
    </article>
  );
}

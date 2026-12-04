"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart, cartKeyFor } from "./CartProvider";
import WishlistButton from "./WishlistButton";
import { CashIcon, ShieldIcon, TruckIcon } from "./Icons";
import { formatPKR } from "@/lib/store";

export default function ProductDetailClient({ product, images, variants, avgRating, reviewCount, freeShippingThreshold }) {
  const { add, items } = useCart();
  const router = useRouter();

  const [activeImage, setActiveImage] = useState(images[0] || product.image);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(() => {
    if (variants.length === 0) return -1;
    const inStockIdx = variants.findIndex((v) => v.stock > 0);
    return inStockIdx >= 0 ? inStockIdx : 0;
  });
  const [qty, setQty] = useState(1);
  const [customText, setCustomText] = useState("");
  const [customImage, setCustomImage] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState("");

  const activeVariant = selectedVariantIdx >= 0 ? variants[selectedVariantIdx] : null;
  const activePrice = activeVariant ? activeVariant.price : product.price;
  const activeCompare = activeVariant ? activeVariant.comparePrice : product.comparePrice;
  const activeStock = activeVariant ? activeVariant.stock : product.stock;
  const activeSize = activeVariant?.size || product.size;
  const activeMaterial = activeVariant?.finish ? `${product.material} (${activeVariant.finish})` : product.material;
  const onSale = activeCompare && activeCompare > activePrice;

  const currentItemKey = cartKeyFor({
    id: product.id,
    variantLabel: activeVariant?.label || null,
    customText: customText.trim(),
    customImage,
  });
  const inCart = items.find((i) => i.key === currentItemKey)?.quantity ?? 0;
  const available = Math.max(0, activeStock - inCart);
  const soldOut = activeStock <= 0;

  async function handleCustomUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadErr("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload/custom", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setUploadErr(data.error || "Upload failed.");
      } else {
        setCustomImage(data.url);
      }
    } catch {
      setUploadErr("Could not upload file. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  function buildPayload() {
    return {
      id: product.id,
      slug: product.slug,
      name: product.name,
      price: activePrice,
      image: product.image,
      stock: activeStock,
      variantLabel: activeVariant?.label || null,
      customText: product.customizable ? customText.trim() : "",
      customImage: product.customizable ? customImage : "",
    };
  }

  return (
    <div className="pdp">
      <div className="pdp-gallery">
        <div className="pdp-media">
          <img src={activeImage} alt={product.name} />
        </div>
        {images.length > 1 && (
          <div className="pdp-thumbs" role="list" aria-label="Product photos">
            {images.map((src, i) => (
              <button
                key={src}
                type="button"
                className={`pdp-thumb ${activeImage === src ? "active" : ""}`}
                onClick={() => setActiveImage(src)}
                aria-label={`View photo ${i + 1}`}
              >
                <img src={src} alt="" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div>
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link href="/shop">Shop</Link>/
          {product.category.parent && (
            <>
              <Link href={`/shop?category=${product.category.parent.slug}`}>{product.category.parent.name}</Link>/
            </>
          )}
          <Link href={`/shop?category=${product.category.slug}`}>{product.category.name}</Link>
        </nav>

        <h1>{product.name}</h1>

        {reviewCount > 0 && (
          <a href="#reviews" className="rating-inline" style={{ marginBottom: "0.5rem" }}>
            <span className="stars">{"★".repeat(Math.round(Number(avgRating)))}</span>
            <strong>{avgRating}</strong> ({reviewCount} {reviewCount === 1 ? "review" : "reviews"})
          </a>
        )}

        <div className="pdp-price">
          {formatPKR(activePrice)}
          {onSale && <s>{formatPKR(activeCompare)}</s>}
        </div>
        <p className="pdp-desc">{product.description}</p>

        {variants.length > 0 && (
          <div className="variant-group">
            <span className="variant-group-label">Size &amp; Finish</span>
            <div className="variant-pills" role="radiogroup" aria-label="Size and finish options">
              {variants.map((v, idx) => (
                <button
                  key={v.label}
                  type="button"
                  role="radio"
                  aria-checked={selectedVariantIdx === idx}
                  disabled={v.stock <= 0}
                  className={`variant-pill ${selectedVariantIdx === idx ? "selected" : ""}`}
                  onClick={() => {
                    setSelectedVariantIdx(idx);
                    setQty(1);
                  }}
                >
                  <span>{v.label}</span>
                  <span className="muted" style={{ fontSize: "0.82rem" }}>
                    {formatPKR(v.price)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {product.customizable && (
          <div className="custom-box">
            <h3>Personalise this piece</h3>
            <p className="muted" style={{ margin: 0, fontSize: "0.88rem" }}>
              {product.customPrompt || "Add your custom text or upload a photo/logo. We send a digital proof on WhatsApp before cutting."}
            </p>
            <div className="field">
              <label htmlFor="pdp-custom-text">Custom text / instructions</label>
              <textarea
                id="pdp-custom-text"
                className="textarea"
                rows={2}
                placeholder="e.g. House 14-B · The Khan Residence (Gold lettering)"
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                maxLength={400}
              />
            </div>
            <div className="field">
              <label htmlFor="pdp-custom-file">Upload your photo / logo (optional, JPG/PNG/WebP max 5MB)</label>
              <input
                id="pdp-custom-file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleCustomUpload}
                disabled={uploading}
              />
              {uploading && <span className="hint">Uploading artwork…</span>}
              {uploadErr && <span className="hint" style={{ color: "var(--danger)" }}>{uploadErr}</span>}
              {customImage && (
                <div className="custom-preview">
                  <img src={customImage} alt="Uploaded custom artwork" />
                  <span style={{ fontSize: "0.85rem", flex: 1 }}>Custom artwork attached ✓</span>
                  <button type="button" className="text-btn" onClick={() => setCustomImage("")}>
                    Remove
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        <dl className="specs">
          <div>
            <dt>Material</dt>
            <dd>{activeMaterial}</dd>
          </div>
          <div>
            <dt>Size</dt>
            <dd>{activeSize}</dd>
          </div>
          <div>
            <dt>Dispatch</dt>
            <dd>Within 3–5 working days</dd>
          </div>
        </dl>

        {soldOut ? (
          <p className="stock-note stock-out">Currently sold out — back in the workshop.</p>
        ) : activeStock <= 5 ? (
          <p className="stock-note stock-low">Only {activeStock} left in stock</p>
        ) : (
          <p className="stock-note" style={{ color: "var(--success)" }}>In stock, ready to ship</p>
        )}

        <div className="buy-row">
          <div className="qty" aria-label="Quantity">
            <button id="qty-decrease" type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="Decrease">
              −
            </button>
            <span>{qty}</span>
            <button
              id="qty-increase"
              type="button"
              onClick={() => setQty((q) => Math.min(available || 1, q + 1))}
              disabled={qty >= available}
              aria-label="Increase"
            >
              +
            </button>
          </div>
          <button
            type="button"
            className="btn"
            id="add-to-cart"
            disabled={soldOut || available === 0 || uploading}
            onClick={() => {
              add(buildPayload(), qty);
              setQty(1);
            }}
          >
            {soldOut ? "Sold out" : available === 0 ? "Max in cart" : "Add to cart"}
          </button>
          <button
            type="button"
            className="btn btn-brass"
            id="buy-now"
            disabled={soldOut || available === 0 || uploading}
            onClick={() => {
              add(buildPayload(), qty);
              router.push("/checkout");
            }}
          >
            Buy now
          </button>
          <WishlistButton
            variant="button"
            product={{
              id: product.id,
              slug: product.slug,
              name: product.name,
              price: activePrice,
              comparePrice: activeCompare,
              image: product.image,
              stock: activeStock,
            }}
          />
        </div>

        <div className="perks">
          <div>
            <TruckIcon /> Free delivery across Pakistan on orders over {formatPKR(freeShippingThreshold)}
          </div>
          <div>
            <CashIcon /> Cash on Delivery, JazzCash, Easypaisa or bank transfer
          </div>
          <div>
            <ShieldIcon /> Rust-proof finish with 1-year warranty
          </div>
        </div>
      </div>
    </div>
  );
}

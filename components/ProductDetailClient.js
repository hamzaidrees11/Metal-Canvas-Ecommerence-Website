"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart, cartKeyFor } from "./CartProvider";
import WishlistButton from "./WishlistButton";
import { CashIcon, ShieldIcon, TruckIcon } from "./Icons";
import { PROVINCES, formatPKR, isValidPakPhone, optimizeImageUrl, shippingFor } from "@/lib/store";
import { detectCardBrand, formatCardLabel, formatCardNumber } from "@/lib/card-utils";
import { fetchJson, makeIdempotencyKey } from "@/lib/fetch-safe";

export default function ProductDetailClient({
  product,
  images,
  variants,
  avgRating,
  reviewCount,
  freeShippingThreshold,
  shippingFee = 250,
  expressProfile = null,
}) {
  const { add, items } = useCart();
  const router = useRouter();

  const gallery = images && images.length > 0 ? images : [product.image].filter(Boolean);
  const [activeIdx, setActiveIdx] = useState(0);
  const activeImage = gallery[activeIdx] || gallery[0] || product.image;
  const touchStartXRef = useRef(null);

  function goPrev() {
    setActiveIdx((idx) => (idx - 1 + gallery.length) % gallery.length);
  }

  function goNext() {
    setActiveIdx((idx) => (idx + 1) % gallery.length);
  }

  function handleTouchStart(e) {
    touchStartXRef.current = e.touches?.[0]?.clientX ?? null;
  }

  function handleTouchEnd(e) {
    if (touchStartXRef.current === null || gallery.length <= 1) return;
    const endX = e.changedTouches?.[0]?.clientX;
    if (typeof endX !== "number") return;
    const dx = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(dx) >= 40) {
      if (dx < 0) goNext();
      else goPrev();
    }
  }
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

  // 1-Click Express Buy Now state + Idempotency guard + ESC close
  const [oneClickBusy, setOneClickBusy] = useState(false);
  const [oneClickErr, setOneClickErr] = useState("");
  const [showExpressModal, setShowExpressModal] = useState(false);
  const idemKeyRef = useRef("");

  useEffect(() => {
    idemKeyRef.current = makeIdempotencyKey("buy");
  }, [product.id, selectedVariantIdx, qty]);

  useEffect(() => {
    if (!showExpressModal) return;
    const onKey = (ev) => {
      if (ev.key === "Escape") setShowExpressModal(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showExpressModal]);
  const [quickForm, setQuickForm] = useState({
    name: expressProfile?.name || "",
    email: expressProfile?.email || "",
    phone: expressProfile?.phone || "",
    address: expressProfile?.address || "",
    city: expressProfile?.city || "",
    province: expressProfile?.province || "Punjab",
    holderName: expressProfile?.name || "",
    number: "",
    expMonth: "",
    expYear: "",
    cvv: "",
    saveCard: Boolean(expressProfile?.loggedIn),
  });

  // Back-in-stock alert state
  const [alertEmail, setAlertEmail] = useState(expressProfile?.email || "");
  const [alertStatus, setAlertStatus] = useState("");
  const [alertBusy, setAlertBusy] = useState(false);

  const activeVariant = selectedVariantIdx >= 0 ? variants[selectedVariantIdx] : null;
  const activePrice = activeVariant ? activeVariant.price : product.price;
  const activeCompare = activeVariant ? activeVariant.comparePrice : product.comparePrice;
  const activeStock = activeVariant ? activeVariant.stock : product.stock;
  const activeSize = activeVariant?.size || product.size;
  const activeMaterial = activeVariant?.finish ? `${product.material} (${activeVariant.finish})` : product.material;
  const onSale = activeCompare && activeCompare > activePrice;

  const lineSubtotal = activePrice * qty;
  const estShipping = shippingFor(lineSubtotal, freeShippingThreshold, shippingFee);
  const estTotal = lineSubtotal + estShipping;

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

  async function handleOneClickBuy() {
    if (oneClickBusy) return;
    setOneClickErr("");
    if (expressProfile?.ready) {
      setOneClickBusy(true);
      if (!idemKeyRef.current) idemKeyRef.current = makeIdempotencyKey("buy");
      const { ok, data, error } = await fetchJson("/api/orders/express", {
        method: "POST",
        headers: { "Idempotency-Key": idemKeyRef.current },
        body: JSON.stringify({
          productId: product.id,
          quantity: qty,
          variantLabel: activeVariant?.label || null,
          customText: product.customizable ? customText.trim() : null,
          customImage: product.customizable ? customImage : null,
          paymentMethod: "CARD",
          savedCardId: expressProfile.defaultCard?.id,
        }),
      });
      if (!ok) {
        setOneClickBusy(false);
        setOneClickErr(error || "Could not complete 1-click purchase.");
        return;
      }
      const qs = data.accessToken ? `?token=${encodeURIComponent(data.accessToken)}` : "";
      router.push(`/order/${data.orderNo}${qs}`);
      return;
    }
    setShowExpressModal(true);
  }

  async function submitExpressModal(e) {
    e.preventDefault();
    if (oneClickBusy) return;
    setOneClickErr("");
    if (!isValidPakPhone(quickForm.phone)) {
      return setOneClickErr("Enter a valid Pakistani mobile number, e.g. 03001234567.");
    }
    setOneClickBusy(true);
    if (!idemKeyRef.current) idemKeyRef.current = makeIdempotencyKey("buy");
    const useSaved = Boolean(expressProfile?.defaultCard);
    const { ok, data, error } = await fetchJson("/api/orders", {
      method: "POST",
      headers: { "Idempotency-Key": idemKeyRef.current },
      body: JSON.stringify({
        name: quickForm.name,
        email: quickForm.email,
        phone: quickForm.phone,
        address: quickForm.address,
        city: quickForm.city,
        province: quickForm.province,
        paymentMethod: "CARD",
        savedCardId: useSaved ? expressProfile.defaultCard.id : null,
        card: useSaved
          ? null
          : {
              holderName: quickForm.holderName || quickForm.name,
              number: quickForm.number,
              expMonth: quickForm.expMonth,
              expYear: quickForm.expYear,
              cvv: quickForm.cvv,
            },
        saveCard: Boolean(expressProfile?.loggedIn && quickForm.saveCard),
        saveAddress: true,
        items: [
          {
            productId: product.id,
            quantity: qty,
            variantLabel: activeVariant?.label || null,
            customText: product.customizable ? customText.trim() : null,
            customImage: product.customizable ? customImage : null,
          },
        ],
      }),
    });
    if (!ok) {
      setOneClickBusy(false);
      return setOneClickErr(error || "Payment could not be completed.");
    }
    const qs = data.accessToken ? `?token=${encodeURIComponent(data.accessToken)}` : "";
    router.push(`/order/${data.orderNo}${qs}`);
  }

  async function subscribeStockAlert(e) {
    e.preventDefault();
    setAlertBusy(true);
    setAlertStatus("");
    try {
      const res = await fetch("/api/stock-alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          email: alertEmail,
          variantLabel: activeVariant?.label || null,
        }),
      });
      const data = await res.json();
      setAlertStatus(res.ok ? data.message || "We will email you as soon as this piece is restocked!" : data.error || "Could not subscribe.");
    } finally {
      setAlertBusy(false);
    }
  }

  return (
    <div className="pdp">
      <div className="pdp-gallery">
        <div
          className="pdp-media"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onKeyDown={(e) => {
            if (gallery.length <= 1) return;
            if (e.key === "ArrowLeft") goPrev();
            if (e.key === "ArrowRight") goNext();
          }}
          tabIndex={gallery.length > 1 ? 0 : undefined}
          aria-label={gallery.length > 1 ? `Product gallery, photo ${activeIdx + 1} of ${gallery.length}` : product.name}
        >
          <img src={optimizeImageUrl(activeImage, 1100)} alt={product.name} fetchPriority="high" decoding="async" />
          {gallery.length > 1 && (
            <>
              <button
                type="button"
                className="pdp-nav pdp-nav-prev"
                onClick={goPrev}
                aria-label="Previous photo"
              >
                ‹
              </button>
              <button
                type="button"
                className="pdp-nav pdp-nav-next"
                onClick={goNext}
                aria-label="Next photo"
              >
                ›
              </button>
              <span className="pdp-counter" aria-live="polite">
                {activeIdx + 1} / {gallery.length}
              </span>
            </>
          )}
        </div>
        {gallery.length > 1 && (
          <div className="pdp-thumbs" role="list" aria-label="Product photos">
            {gallery.map((src, i) => (
              <button
                key={`${src}-${i}`}
                type="button"
                className={`pdp-thumb ${activeIdx === i ? "active" : ""}`}
                onClick={() => setActiveIdx(i)}
                aria-label={`View photo ${i + 1} of ${gallery.length}`}
                aria-current={activeIdx === i ? "true" : undefined}
              >
                <img src={optimizeImageUrl(src, 220)} alt="" loading="lazy" decoding="async" />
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
              {product.customPrompt || "Add your custom text or upload a photo/logo. We post a digital proof on your order page & notify you by email before cutting."}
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
          <div className="panel" style={{ margin: "1rem 0", display: "grid", gap: "0.65rem" }}>
            <p className="stock-note stock-out" style={{ margin: 0 }}>
              Currently sold out — get an automatic email the moment we restock.
            </p>
            <form onSubmit={subscribeStockAlert} style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <input
                type="email"
                className="input"
                required
                placeholder="Enter your email for restock alert…"
                value={alertEmail}
                onChange={(e) => setAlertEmail(e.target.value)}
                style={{ flex: 1, minWidth: 200 }}
              />
              <button type="submit" className="btn btn-brass btn-sm" disabled={alertBusy}>
                {alertBusy ? "Saving…" : "Notify me"}
              </button>
            </form>
            {alertStatus && <span className="hint" style={{ color: "var(--success)" }}>{alertStatus}</span>}
          </div>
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
            disabled={soldOut || uploading || oneClickBusy}
            onClick={handleOneClickBuy}
          >
            {oneClickBusy
              ? "Processing…"
              : expressProfile?.ready
              ? `⚡ 1-Click Buy · ${formatPKR(estTotal)}`
              : "⚡ 1-Click Buy Now"}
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

        {expressProfile?.ready && !soldOut && (
          <p className="hint" style={{ marginTop: "0.5rem" }}>
            ⚡ Charges <strong>{formatCardLabel(expressProfile.defaultCard)}</strong> &amp; ships to{" "}
            <strong>{expressProfile.city}</strong> in 1 click ({estShipping === 0 ? "Free delivery" : `+${formatPKR(estShipping)} delivery`}).{" "}
            <Link href="/account#saved-cards" className="link">Change card</Link>
          </p>
        )}

        {oneClickErr && !showExpressModal && (
          <div className="alert alert-error" style={{ marginTop: "0.75rem" }}>
            {oneClickErr}
          </div>
        )}

        <div className="perks">
          <div>
            <TruckIcon /> Free delivery across Pakistan on orders over {formatPKR(freeShippingThreshold)}
          </div>
          <div>
            <CashIcon /> 1-Click Card, Cash on Delivery, Easypaisa or Bank Transfer
          </div>
          <div>
            <ShieldIcon /> Rust-proof finish with 1-year warranty
          </div>
        </div>
      </div>

      {showExpressModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="1-Click Express Checkout" onClick={() => setShowExpressModal(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
              <div>
                <span className="eyebrow">⚡ Instant Card Checkout</span>
                <h2 style={{ margin: "0.15rem 0 0", fontSize: "1.35rem" }}>{product.name} × {qty}</h2>
              </div>
              <button type="button" className="icon-btn" onClick={() => setShowExpressModal(false)} aria-label="Close">
                ✕
              </button>
            </div>

            <div className="demo-box" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
              <span>
                {activeVariant ? `${activeVariant.label} · ` : ""}
                {estShipping === 0 ? "Free delivery" : `Includes ${formatPKR(estShipping)} delivery`}
              </span>
              <strong className="price">{formatPKR(estTotal)}</strong>
            </div>

            <form onSubmit={submitExpressModal} style={{ display: "grid", gap: "0.75rem" }}>
              <div className="form-grid">
                <div className="field">
                  <label>Full name *</label>
                  <input className="input" required value={quickForm.name} onChange={(e) => setQuickForm((f) => ({ ...f, name: e.target.value }))} />
                </div>
                <div className="field">
                  <label>Mobile *</label>
                  <input className="input" required placeholder="03XX XXXXXXX" value={quickForm.phone} onChange={(e) => setQuickForm((f) => ({ ...f, phone: e.target.value }))} />
                </div>
                <div className="field full">
                  <label>Email *</label>
                  <input className="input" type="email" required value={quickForm.email} onChange={(e) => setQuickForm((f) => ({ ...f, email: e.target.value }))} />
                </div>
                <div className="field full">
                  <label>Delivery address *</label>
                  <input className="input" required placeholder="House #, street, area" value={quickForm.address} onChange={(e) => setQuickForm((f) => ({ ...f, address: e.target.value }))} />
                </div>
                <div className="field">
                  <label>City *</label>
                  <input className="input" required placeholder="Lahore" value={quickForm.city} onChange={(e) => setQuickForm((f) => ({ ...f, city: e.target.value }))} />
                </div>
                <div className="field">
                  <label>Province *</label>
                  <select className="select" value={quickForm.province} onChange={(e) => setQuickForm((f) => ({ ...f, province: e.target.value }))}>
                    {PROVINCES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
              </div>

              {expressProfile?.defaultCard ? (
                <div className="alert alert-success" style={{ fontSize: "0.88rem" }}>
                  Paying with saved card: <strong>{formatCardLabel(expressProfile.defaultCard)}</strong>
                </div>
              ) : (
                <div className="form-grid" style={{ paddingTop: "0.5rem", borderTop: "1px solid var(--line)" }}>
                  <div className="field full">
                    <label style={{ display: "flex", justifyContent: "space-between" }}>
                      <span>Card number *</span>
                      {quickForm.number.replace(/\D/g, "").length >= 1 && <span className="eyebrow">{detectCardBrand(quickForm.number)}</span>}
                    </label>
                    <input
                      className="input"
                      required
                      inputMode="numeric"
                      placeholder="4242 4242 4242 4242"
                      value={quickForm.number}
                      onChange={(e) => setQuickForm((f) => ({ ...f, number: formatCardNumber(e.target.value) }))}
                    />
                  </div>
                  <div className="field">
                    <label>MM *</label>
                    <input className="input" required maxLength={2} placeholder="08" value={quickForm.expMonth} onChange={(e) => setQuickForm((f) => ({ ...f, expMonth: e.target.value.replace(/\D/g, "").slice(0, 2) }))} />
                  </div>
                  <div className="field">
                    <label>YYYY *</label>
                    <input className="input" required maxLength={4} placeholder="2028" value={quickForm.expYear} onChange={(e) => setQuickForm((f) => ({ ...f, expYear: e.target.value.replace(/\D/g, "").slice(0, 4) }))} />
                  </div>
                  <div className="field full">
                    <label>CVV *</label>
                    <input className="input" type="password" required maxLength={4} placeholder="•••" value={quickForm.cvv} onChange={(e) => setQuickForm((f) => ({ ...f, cvv: e.target.value.replace(/\D/g, "").slice(0, 4) }))} />
                  </div>
                  {expressProfile?.loggedIn && (
                    <label className="field full" style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: "0.5rem", cursor: "pointer" }}>
                      <input type="checkbox" checked={quickForm.saveCard} onChange={(e) => setQuickForm((f) => ({ ...f, saveCard: e.target.checked }))} />
                      <span style={{ fontSize: "0.86rem" }}>Save card &amp; address for future 1-Click Checkout</span>
                    </label>
                  )}
                </div>
              )}

              {oneClickErr && <div className="alert alert-error">{oneClickErr}</div>}

              <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", marginTop: "0.25rem" }}>
                <button type="submit" className="btn btn-brass" style={{ flex: 1 }} disabled={oneClickBusy}>
                  {oneClickBusy ? "Authorizing…" : `Pay ${formatPKR(estTotal)} Now`}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    add(buildPayload(), qty);
                    setShowExpressModal(false);
                    router.push("/checkout");
                  }}
                >
                  Pay via COD / Easypaisa / Bank
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

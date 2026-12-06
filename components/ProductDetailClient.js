"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart, cartKeyFor } from "./CartProvider";
import WishlistButton from "./WishlistButton";
import ProductDescription from "./ProductDescription";
import { CashIcon, ShieldIcon, TruckIcon } from "./Icons";
import {
  PROVINCES,
  formatPKR,
  isValidPakPhone,
  isVideoMediaUrl,
  optimizeImageUrl,
  optimizeVideoUrl,
  resolveProductPricing,
  shippingFor,
  videoPosterUrl,
} from "@/lib/store";
import { formatCardLabel } from "@/lib/card-utils";
import { fetchJson, makeIdempotencyKey } from "@/lib/fetch-safe";
import {
  extractProductFacets,
  getColorHex,
  resolveVariantAvailability,
} from "@/lib/catalog-taxonomy";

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
  const photoGallery = gallery.filter((u) => !isVideoMediaUrl(u));
  const photoIndices = gallery
    .map((u, idx) => (!isVideoMediaUrl(u) ? idx : -1))
    .filter((idx) => idx >= 0);

  const [activeIdx, setActiveIdx] = useState(0);
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(photoIndices.length > 1);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const activeImage = gallery[activeIdx] || gallery[0] || product.image;
  const activeIsVideo = isVideoMediaUrl(activeImage);
  const touchStartXRef = useRef(null);
  const pdpMediaRef = useRef(null);
  const dragStateRef = useRef({ active: false, pointerId: null, startX: 0, startY: 0, originX: 0, originY: 0, moved: false });

  const photoKey = photoIndices.join(",");

  // Chained setTimeout advances product photos reliably without stalling on mouse hover or OS reduced-motion
  useEffect(() => {
    const indices = photoKey ? photoKey.split(",").map(Number) : [];
    if (!autoPlay || activeIsVideo || videoPlaying || zoom > 1 || indices.length <= 1) return;
    const timer = window.setTimeout(() => {
      setActiveIdx((cur) => {
        const pos = indices.indexOf(cur);
        const nextPos = pos >= 0 ? (pos + 1) % indices.length : 0;
        return indices[nextPos];
      });
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [activeIdx, autoPlay, activeIsVideo, videoPlaying, zoom, photoKey]);

  function clampPan(nextX, nextY, scale) {
    const el = pdpMediaRef.current;
    if (!el || scale <= 1) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    const maxX = Math.max(0, ((scale - 1) * rect.width) / 2);
    const maxY = Math.max(0, ((scale - 1) * rect.height) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, nextX)),
      y: Math.max(-maxY, Math.min(maxY, nextY)),
    };
  }

  function resetZoom() {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setIsDragging(false);
    dragStateRef.current.active = false;
  }

  function stepZoomIn() {
    if (activeIsVideo) return;
    setAutoPlay(false);
    setZoom((prev) => {
      const next = prev < 2 ? 2.5 : Math.min(4, Math.round(prev) + 1);
      setPan((curPan) => clampPan(curPan.x, curPan.y, next));
      return next;
    });
  }

  function stepZoomOut() {
    setZoom((prev) => {
      const next = prev <= 2 ? 1 : Math.max(1, prev - 1);
      if (next <= 1) {
        setPan({ x: 0, y: 0 });
        setIsDragging(false);
      } else {
        setPan((curPan) => clampPan(curPan.x, curPan.y, next));
      }
      return next;
    });
  }

  function handleZoomPointerDown(e) {
    if (activeIsVideo) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
    if (e.target.closest?.("button, a, video")) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
      moved: false,
    };
    if (zoom > 1) setIsDragging(true);
  }

  function handleZoomPointerMove(e) {
    const st = dragStateRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (Math.hypot(dx, dy) > 5) {
      st.moved = true;
    }
    if (zoom > 1 && st.moved) {
      setPan(clampPan(st.originX + dx, st.originY + dy, zoom));
    }
  }

  function handleZoomPointerUp(e) {
    const st = dragStateRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    const wasMoved = st.moved;
    st.active = false;
    setIsDragging(false);

    if (!wasMoved) {
      if (zoom > 1) {
        resetZoom();
      } else {
        const targetScale = 2.5;
        const rect = pdpMediaRef.current?.getBoundingClientRect();
        let nextPan = { x: 0, y: 0 };
        if (rect) {
          const offsetX = e.clientX - (rect.left + rect.width / 2);
          const offsetY = e.clientY - (rect.top + rect.height / 2);
          nextPan = clampPan(-offsetX * (targetScale - 1), -offsetY * (targetScale - 1), targetScale);
        }
        setAutoPlay(false);
        setZoom(targetScale);
        setPan(nextPan);
      }
    }
  }

  function handleZoomPointerCancel(e) {
    const st = dragStateRef.current;
    if (st.active && st.pointerId === e.pointerId) {
      st.active = false;
      setIsDragging(false);
    }
  }

  function selectGalleryIndex(nextIdx, { pauseAuto = false } = {}) {
    if (pauseAuto) setAutoPlay(false);
    resetZoom();
    setActiveIdx(nextIdx);
    const chosen = gallery[nextIdx];
    if (chosen && !isVideoMediaUrl(chosen)) {
      const pIdx = photoGallery.indexOf(chosen);
      if (pIdx >= 0) setSelectedPhotoIdx(pIdx);
    }
  }

  function goPrev() {
    selectGalleryIndex((activeIdx - 1 + gallery.length) % gallery.length, { pauseAuto: false });
  }

  function goNext() {
    selectGalleryIndex((activeIdx + 1) % gallery.length, { pauseAuto: false });
  }

  function handleTouchStart(e) {
    if (zoom > 1) {
      touchStartXRef.current = null;
      return;
    }
    touchStartXRef.current = e.touches?.[0]?.clientX ?? null;
  }

  function handleTouchEnd(e) {
    if (zoom > 1 || touchStartXRef.current === null || gallery.length <= 1) return;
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

  const hasSavedCard = Boolean(expressProfile?.defaultCard);

  // 1-Click Express Buy Now state (only active when user has saved card details) + ESC close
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
  });

  // Back-in-stock alert state
  const [alertEmail, setAlertEmail] = useState(expressProfile?.email || "");
  const [alertStatus, setAlertStatus] = useState("");
  const [alertBusy, setAlertBusy] = useState(false);

  const activeVariant = selectedVariantIdx >= 0 ? variants[selectedVariantIdx] : null;
  const activePricing = resolveProductPricing(product, activeVariant);
  const activePrice = activePricing.price;
  const activeCompare = activePricing.originalPrice;
  const activeStock = activeVariant ? activeVariant.stock : product.stock;
  const activeSize = activeVariant?.size || product.size;
  const activeMaterial = activeVariant?.finish ? `${product.material} (${activeVariant.finish})` : product.material;
  const onSale = activePricing.onSale;
  const discountPercent = activePricing.discountPercent;
  const productFacets = extractProductFacets(product);
  const activeAvailability = activeVariant
    ? resolveVariantAvailability(activeVariant, product)
    : productFacets.availability;

  // Chosen colour/variant photo & label sent to Cart & OrderItem so the exact selected colour is delivered
  const hasPhotoChoice = variants.length === 0 && photoGallery.length > 1;
  const safePhotoIdx = selectedPhotoIdx < photoGallery.length ? selectedPhotoIdx : 0;
  const selectedVariantImage = activeVariant
    ? activeVariant.image || photoGallery[selectedVariantIdx] || product.image
    : photoGallery[safePhotoIdx] || product.image;
  const selectedOptionLabel = activeVariant
    ? activeVariant.label
    : hasPhotoChoice
    ? safePhotoIdx === 0
      ? "Option 1 (Main)"
      : `Option ${safePhotoIdx + 1}`
    : null;

  const lineSubtotal = activePrice * qty;
  const estShipping = shippingFor(lineSubtotal, freeShippingThreshold, shippingFee);
  const estTotal = lineSubtotal + estShipping;

  const currentItemKey = cartKeyFor({
    id: product.id,
    variantLabel: selectedOptionLabel,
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
      image: selectedVariantImage,
      stock: activeStock,
      allowCod: Boolean(product.allowCod),
      variantLabel: selectedOptionLabel,
      customText: product.customizable ? customText.trim() : "",
      customImage: product.customizable ? customImage : "",
    };
  }

  function handleCheckoutNow() {
    if (soldOut || uploading) return;
    if (available > 0) {
      add(buildPayload(), Math.min(qty, available));
    }
    router.push("/checkout");
  }

  async function handleOneClickBuy() {
    if (!hasSavedCard) {
      handleCheckoutNow();
      return;
    }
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
          variantLabel: selectedOptionLabel,
          selectedImage: selectedVariantImage,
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
    if (oneClickBusy || !hasSavedCard) return;
    setOneClickErr("");
    if (!isValidPakPhone(quickForm.phone)) {
      return setOneClickErr("Enter a valid Pakistani mobile number, e.g. 03001234567.");
    }
    setOneClickBusy(true);
    if (!idemKeyRef.current) idemKeyRef.current = makeIdempotencyKey("buy");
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
        savedCardId: expressProfile.defaultCard.id,
        saveAddress: true,
        items: [
          {
            productId: product.id,
            quantity: qty,
            variantLabel: selectedOptionLabel,
            selectedImage: selectedVariantImage,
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
          ref={pdpMediaRef}
          className={`pdp-media ${!activeIsVideo ? (zoom > 1 ? (isDragging ? "is-zoomed is-dragging" : "is-zoomed") : "is-zoomable") : ""}`}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onPointerDown={handleZoomPointerDown}
          onPointerMove={handleZoomPointerMove}
          onPointerUp={handleZoomPointerUp}
          onPointerCancel={handleZoomPointerCancel}
          onKeyDown={(e) => {
            if (e.key === "Escape" && zoom > 1) {
              resetZoom();
              return;
            }
            if ((e.key === "+" || e.key === "=") && !activeIsVideo) {
              stepZoomIn();
              return;
            }
            if (e.key === "-" && !activeIsVideo) {
              stepZoomOut();
              return;
            }
            if (gallery.length <= 1) return;
            if (e.key === "ArrowLeft") goPrev();
            if (e.key === "ArrowRight") goNext();
          }}
          tabIndex={0}
          aria-label={
            activeIsVideo
              ? `Product video ${activeIdx + 1} of ${gallery.length}`
              : `${product.name}${gallery.length > 1 ? `, photo ${activeIdx + 1} of ${gallery.length}` : ""}. ${zoom > 1 ? `Zoomed ${zoom}x — drag to pan or click to zoom out` : "Click photo to zoom in"}`
          }
        >
          {activeIsVideo ? (
            <video
              key={activeImage}
              src={optimizeVideoUrl(activeImage)}
              poster={videoPosterUrl(activeImage, optimizeImageUrl(product.image, 1100))}
              className="pdp-video"
              controls
              playsInline
              preload="metadata"
              onPlay={() => {
                setVideoPlaying(true);
                setAutoPlay(false);
              }}
              onPause={() => setVideoPlaying(false)}
              onEnded={() => setVideoPlaying(false)}
            />
          ) : (
            <img
              key={activeImage}
              src={optimizeImageUrl(activeImage, zoom > 1 ? 2000 : 1200)}
              alt={product.name}
              draggable={false}
              className={`pdp-fade-in pdp-zoom-img ${isDragging ? "no-transition" : ""}`}
              style={{
                transform: zoom > 1 ? `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})` : undefined,
              }}
              fetchPriority="high"
              decoding="async"
            />
          )}

          {!activeIsVideo && (
            <div
              className="pdp-zoom-controls"
              aria-label="Image zoom controls"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                id="pdp-zoom-out"
                className="pdp-zoom-btn"
                onClick={stepZoomOut}
                disabled={zoom <= 1}
                aria-label="Zoom out"
                title="Zoom out"
              >
                −
              </button>
              <button
                type="button"
                id="pdp-zoom-toggle"
                className="pdp-zoom-btn pdp-zoom-level"
                onClick={() => (zoom > 1 ? resetZoom() : stepZoomIn())}
                aria-label={zoom > 1 ? "Reset zoom to 100%" : "Zoom in to inspect details"}
                title={zoom > 1 ? "Click to zoom out" : "Click to zoom in"}
              >
                {zoom > 1 ? `${Number(zoom.toFixed(1))}×` : "Zoom"}
              </button>
              <button
                type="button"
                id="pdp-zoom-in"
                className="pdp-zoom-btn"
                onClick={stepZoomIn}
                disabled={zoom >= 4}
                aria-label="Zoom in"
                title="Zoom in"
              >
                +
              </button>
            </div>
          )}

          {!activeIsVideo && (
            <span className="pdp-zoom-hint" aria-live="polite">
              {zoom > 1 ? "Drag to pan · Click to zoom out" : "Click photo to zoom"}
            </span>
          )}

          {gallery.length > 1 && (
            <>
              <button
                type="button"
                className="pdp-nav pdp-nav-prev"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  goPrev();
                }}
                aria-label="Previous photo or video"
              >
                ‹
              </button>
              <button
                type="button"
                className="pdp-nav pdp-nav-next"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  goNext();
                }}
                aria-label="Next photo or video"
              >
                ›
              </button>
              {photoIndices.length > 1 && !activeIsVideo && (
                <button
                  type="button"
                  className="pdp-autoplay-btn"
                  id="pdp-autoplay-toggle"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setAutoPlay((p) => !p);
                  }}
                  aria-label={autoPlay ? "Pause photo slideshow" : "Play photo slideshow"}
                  title={autoPlay ? "Pause slideshow" : "Play slideshow"}
                >
                  {autoPlay ? "⏸" : "▶"}
                </button>
              )}
              <span className="pdp-counter" aria-live="polite">
                {activeIsVideo ? "▶ Video · " : ""}
                {activeIdx + 1} / {gallery.length}
              </span>
            </>
          )}
        </div>
        {gallery.length > 1 && (
          <div className="pdp-thumbs" role="list" aria-label="Product photos and videos">
            {gallery.map((src, i) => {
              const isVid = isVideoMediaUrl(src);
              const thumbPoster = isVid
                ? videoPosterUrl(src, optimizeImageUrl(product.image, 220))
                : optimizeImageUrl(src, 220);
              return (
                <button
                  key={`${src}-${i}`}
                  type="button"
                  className={`pdp-thumb ${activeIdx === i ? "active" : ""} ${isVid ? "pdp-thumb-video" : ""}`}
                  onClick={() => selectGalleryIndex(i, { pauseAuto: isVid })}
                  aria-label={isVid ? `Play product video ${i + 1}` : `View photo ${i + 1} of ${gallery.length}`}
                  aria-current={activeIdx === i ? "true" : undefined}
                >
                  <img src={thumbPoster} alt="" loading="lazy" decoding="async" />
                  {isVid && (
                    <span className="pdp-thumb-video-badge" aria-hidden="true">
                      ▶
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div>
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <span aria-hidden="true">›</span>
          {product.category.parent && (
            <>
              <Link href={`/shop?category=${encodeURIComponent(product.category.parent.slug)}`}>
                {product.category.parent.name}
              </Link>
              <span aria-hidden="true">›</span>
            </>
          )}
          <Link href={`/shop?category=${encodeURIComponent(product.category.slug)}`}>{product.category.name}</Link>
          <span aria-hidden="true">›</span>
          <span aria-current="page" className="crumbs-current">{product.name}</span>
        </nav>

        <h1>{product.name}</h1>

        <div className="pdp-meta-chips" style={{ marginTop: "0.45rem", marginBottom: "0.35rem" }}>
          <span className={`tag ${activeAvailability === "ready-made" && !soldOut ? "tag-ready" : "tag-mto"}`}>
            {activeAvailability === "ready-made" && !soldOut
              ? "Ready-Made (In Stock) · Ready to Ship"
              : soldOut
                ? "Currently Out of Stock"
                : "Made-to-Order"}
          </span>
          {productFacets.placement.slice(0, 2).map((pl) => (
            <span key={pl} className="tag">{pl}</span>
          ))}
          {productFacets.sizeBucket && <span className="tag">Size: {productFacets.sizeBucket}</span>}
        </div>

        {reviewCount > 0 && (
          <a href="#reviews" className="rating-inline" style={{ marginBottom: "0.5rem" }}>
            <span className="stars">{"★".repeat(Math.round(Number(avgRating)))}</span>
            <strong>{avgRating}</strong> ({reviewCount} {reviewCount === 1 ? "review" : "reviews"})
          </a>
        )}

        <div className="pdp-price">
          <span>{formatPKR(activePrice)}</span>
          {onSale && (
            <>
              <s aria-label={`Original price ${formatPKR(activeCompare)}`}>{formatPKR(activeCompare)}</s>
              {discountPercent > 0 && <span className="tag tag-sale">−{discountPercent}%</span>}
            </>
          )}
        </div>
        <ProductDescription text={product.description} />

        {variants.length > 0 && (
          <div className="variant-group">
            <span className="variant-group-label">Choose Colour, Size &amp; Finish *</span>
            <div className="variant-pills" role="radiogroup" aria-label="Colour, size and finish options">
              {variants.map((v, idx) => {
                const vImg = v.image || gallery[idx] || null;
                const vPricing = resolveProductPricing(product, v);
                const vAvail = resolveVariantAvailability(v, product);
                const swatchHex = getColorHex(v.finish || v.label);
                return (
                  <button
                    key={v.label}
                    type="button"
                    role="radio"
                    aria-checked={selectedVariantIdx === idx}
                    disabled={v.stock <= 0 && vAvail === "ready-made"}
                    className={`variant-pill ${selectedVariantIdx === idx ? "selected" : ""}`}
                    onClick={() => {
                      setSelectedVariantIdx(idx);
                      setQty(1);
                      if (vImg) {
                        const gIdx = gallery.indexOf(vImg);
                        if (gIdx >= 0) setActiveIdx(gIdx);
                      }
                    }}
                  >
                    {vImg ? (
                      <img
                        src={optimizeImageUrl(vImg, 100)}
                        alt=""
                        className="variant-pill-img"
                        loading="lazy"
                        decoding="async"
                      />
                    ) : (
                      <span className="color-dot" style={{ background: swatchHex, width: 18, height: 18 }} aria-hidden="true" />
                    )}
                    <span style={{ display: "grid", textAlign: "left", gap: "0.1rem" }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
                        <span className="color-dot" style={{ background: swatchHex }} aria-hidden="true" />
                        <span>{v.label}</span>
                      </span>
                      <span className="muted" style={{ fontSize: "0.8rem", display: "inline-flex", gap: "0.35rem", alignItems: "baseline", flexWrap: "wrap" }}>
                        <span>{formatPKR(vPricing.price)}</span>
                        {vPricing.onSale && <s style={{ fontSize: "0.74rem", opacity: 0.75 }}>{formatPKR(vPricing.originalPrice)}</s>}
                        <span className={`variant-avail-pill ${vAvail === "ready-made" ? "ready" : "mto"}`}>
                          {vAvail === "ready-made" ? "Ready-Made (In Stock)" : "Made-to-Order"}
                        </span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {hasPhotoChoice && (
          <div className="variant-group">
            <span className="variant-group-label">
              Select Colour / Variant Photo: <strong>{selectedOptionLabel}</strong>
            </span>
            <div className="checkout-color-grid" role="radiogroup" aria-label="Select colour or variant photo">
              {photoGallery.map((src, i) => {
                const lbl = i === 0 ? "Option 1 (Main)" : `Option ${i + 1}`;
                const galleryIdx = gallery.indexOf(src);
                return (
                  <button
                    key={`${src}-${i}`}
                    type="button"
                    role="radio"
                    aria-checked={safePhotoIdx === i}
                    className={`checkout-color-chip ${safePhotoIdx === i ? "selected" : ""}`}
                    onClick={() => {
                      setSelectedPhotoIdx(i);
                      if (galleryIdx >= 0) selectGalleryIndex(galleryIdx, { pauseAuto: true });
                    }}
                  >
                    <img src={optimizeImageUrl(src, 100)} alt="" loading="lazy" decoding="async" />
                    <span>{lbl}</span>
                  </button>
                );
              })}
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
            onClick={hasSavedCard ? handleOneClickBuy : handleCheckoutNow}
          >
            {hasSavedCard
              ? oneClickBusy
                ? "Processing…"
                : expressProfile?.ready
                ? `⚡ 1-Click Buy · ${formatPKR(estTotal)}`
                : "⚡ 1-Click Buy Now"
              : "Checkout"}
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
            <CashIcon />{" "}
            {product.allowCod
              ? "1-Click Card, Cash on Delivery (COD), Easypaisa or Bank Transfer"
              : "Advance payment required (1-Click Card, Easypaisa or Bank Transfer)"}
          </div>
          <div>
            <ShieldIcon /> Rust-proof finish with 1-year warranty
          </div>
        </div>
      </div>

      {showExpressModal && hasSavedCard && (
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

              <div className="alert alert-success" style={{ fontSize: "0.88rem" }}>
                Paying with saved card: <strong>{formatCardLabel(expressProfile.defaultCard)}</strong>
              </div>

              {oneClickErr && <div className="alert alert-error">{oneClickErr}</div>}

              <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", marginTop: "0.25rem" }}>
                <button type="submit" className="btn btn-brass" style={{ flex: 1 }} disabled={oneClickBusy}>
                  {oneClickBusy ? "Authorizing…" : `Pay ${formatPKR(estTotal)} Now`}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    if (available > 0) add(buildPayload(), Math.min(qty, available));
                    setShowExpressModal(false);
                    router.push("/checkout");
                  }}
                >
                  Go to full Checkout
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

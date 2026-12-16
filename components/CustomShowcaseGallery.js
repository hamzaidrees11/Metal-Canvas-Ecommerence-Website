"use client";

import { useEffect, useState } from "react";
import { formatPKR, optimizeImageUrl } from "@/lib/store";

function ShowcaseCard({ item, onInspect, onRequestSimilar }) {
  const images = Array.isArray(item.images) && item.images.length > 0 ? item.images : [];
  const [activeIdx, setActiveIdx] = useState(0);
  const currentImg = images[activeIdx] || images[0] || "";

  return (
    <article className="custom-showcase-card" id={`showcase-item-${item.id}`}>
      <div className="custom-showcase-media">
        {currentImg && (
          <button
            type="button"
            className="custom-showcase-img-btn"
            onClick={() => onInspect(item, activeIdx)}
            aria-label={`Inspect full photo of ${item.title}`}
          >
            <img
              src={optimizeImageUrl(currentImg, 800)}
              alt={item.title}
              loading="lazy"
              decoding="async"
            />
          </button>
        )}
        <span className="custom-showcase-badge">Completed Custom Work</span>
        {item.city && <span className="custom-showcase-city-badge">{item.city}</span>}
      </div>

      {images.length > 1 && (
        <div className="custom-showcase-thumbs" role="tablist" aria-label={`Photos of ${item.title}`}>
          {images.map((url, idx) => (
            <button
              key={url}
              type="button"
              role="tab"
              aria-selected={idx === activeIdx}
              className={`custom-showcase-thumb ${idx === activeIdx ? "active" : ""}`}
              onClick={() => setActiveIdx(idx)}
            >
              <img src={optimizeImageUrl(url, 160)} alt={`${item.title} view ${idx + 1}`} loading="lazy" decoding="async" />
            </button>
          ))}
        </div>
      )}

      <div className="custom-showcase-body">
        <div className="custom-showcase-title-row">
          <h3>{item.title}</h3>
          {item.price > 0 && <strong className="price">{formatPKR(item.price)}</strong>}
        </div>

        {(item.dimensions || item.material || item.finish) && (
          <div className="custom-spec-pills">
            {item.dimensions && (
              <span>
                <strong>Size:</strong> {item.dimensions}
              </span>
            )}
            {item.material && (
              <span>
                <strong>Material:</strong> {item.material}
              </span>
            )}
            {item.finish && (
              <span>
                <strong>Finish:</strong> {item.finish}
              </span>
            )}
          </div>
        )}

        <p className="custom-showcase-details">{item.details}</p>

        <div className="custom-showcase-foot">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onRequestSimilar(item.title)}
          >
            Request Similar Custom Design ↑
          </button>
        </div>
      </div>
    </article>
  );
}

export default function CustomShowcaseGallery({ items = [] }) {
  const [lightbox, setLightbox] = useState(null); // { item, index }

  useEffect(() => {
    if (!lightbox) return;
    function onKeyDown(e) {
      if (e.key === "Escape") setLightbox(null);
      if (e.key === "ArrowRight") {
        setLightbox((prev) =>
          prev && prev.item.images.length > 1
            ? { ...prev, index: (prev.index + 1) % prev.item.images.length }
            : prev
        );
      }
      if (e.key === "ArrowLeft") {
        setLightbox((prev) =>
          prev && prev.item.images.length > 1
            ? { ...prev, index: (prev.index - 1 + prev.item.images.length) % prev.item.images.length }
            : prev
        );
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightbox]);

  if (!Array.isArray(items) || items.length === 0) return null;

  function requestSimilar(title) {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("mc:prefill-custom-title", { detail: { title } }));
    }
  }

  return (
    <section className="custom-showcase-section" id="custom-completed-showcase" aria-labelledby="custom-showcase-heading">
      <div className="custom-showcase-head">
        <div>
          <span className="eyebrow">Crafted by Metal Canvas Workshop</span>
          <h2 id="custom-showcase-heading" style={{ margin: "0.35rem 0 0" }}>
            Recently Completed Custom Projects ({items.length})
          </h2>
          <p className="muted" style={{ margin: "0.4rem 0 0", maxWidth: "60ch" }}>
            Real custom pieces crafted and delivered for our clients — click any photo to inspect full finishing and
            welding quality up close.
          </p>
        </div>
      </div>

      <div className="custom-showcase-grid">
        {items.map((item) => (
          <ShowcaseCard
            key={item.id}
            item={item}
            onInspect={(it, idx) => setLightbox({ item: it, index: idx })}
            onRequestSimilar={requestSimilar}
          />
        ))}
      </div>

      {lightbox && (
        <div
          className="custom-showcase-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.item.title}
          onClick={() => setLightbox(null)}
        >
          <div className="custom-showcase-lightbox-inner" onClick={(e) => e.stopPropagation()}>
            <div className="custom-showcase-lightbox-top">
              <div style={{ minWidth: 0 }}>
                <strong style={{ display: "block", fontSize: "1rem" }}>{lightbox.item.title}</strong>
                {lightbox.item.city && (
                  <span className="muted" style={{ fontSize: "0.82rem" }}>
                    Crafted &amp; Delivered · {lightbox.item.city}
                  </span>
                )}
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setLightbox(null)}
                aria-label="Close photo preview"
              >
                Close ×
              </button>
            </div>

            <div className="custom-showcase-lightbox-stage">
              <img
                src={optimizeImageUrl(lightbox.item.images[lightbox.index], 1400)}
                alt={lightbox.item.title}
              />
            </div>

            {lightbox.item.images.length > 1 && (
              <div className="custom-showcase-lightbox-nav">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    setLightbox((prev) => ({
                      ...prev,
                      index: (prev.index - 1 + prev.item.images.length) % prev.item.images.length,
                    }))
                  }
                >
                  ← Previous
                </button>
                <span className="muted" style={{ fontSize: "0.82rem" }}>
                  Photo {lightbox.index + 1} of {lightbox.item.images.length}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    setLightbox((prev) => ({
                      ...prev,
                      index: (prev.index + 1) % prev.item.images.length,
                    }))
                  }
                >
                  Next →
                </button>
              </div>
            )}

            <p className="muted" style={{ margin: 0, fontSize: "0.88rem", lineHeight: 1.5 }}>
              {lightbox.item.details}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

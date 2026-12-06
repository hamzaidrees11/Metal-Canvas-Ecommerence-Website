"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { isSafeMediaUrl, isVideoMediaUrl, optimizeImageUrl, optimizeVideoUrl } from "@/lib/store";
import { ArrowIcon } from "./Icons";

const subscribeHydrated = () => () => {};

export default function HeroShowcase({ hero, storeName = "Metal Canvas" }) {
  const rawSlides = [hero?.image, ...(Array.isArray(hero?.images) ? hero.images : [])]
    .map((u) => (typeof u === "string" ? u.trim() : ""))
    .filter((u) => u && isSafeMediaUrl(u));
  const slides = rawSlides.length > 0 ? [...new Set(rawSlides)] : ["/images/metal_shelf.jpg"];
  const slidesKey = slides.join("|");

  const [activeIdx, setActiveIdx] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const hydrated = useSyncExternalStore(subscribeHydrated, () => true, () => false);
  const videoRefs = useRef(new Map());

  const safeIdx = activeIdx < slides.length ? activeIdx : 0;
  const parsedInterval = Number(hero?.intervalSeconds);
  const intervalSeconds = Number.isFinite(parsedInterval) && parsedInterval > 0 ? parsedInterval : 5;
  const intervalMs = Math.max(2, Math.min(15, intervalSeconds)) * 1000;
  const autoRotateEnabled = hero?.autoRotate !== false && hero?.autoRotate !== "false";
  const shouldAutoRotate = slides.length > 1 && autoRotateEnabled && !userPaused;

  // Chained setTimeout resets cleanly on manual dot click and never stalls on mouse hover or OS reduced-motion
  useEffect(() => {
    if (!shouldAutoRotate) return;
    const timer = window.setTimeout(() => {
      setActiveIdx((prev) => {
        const current = prev < slides.length ? prev : 0;
        return (current + 1) % slides.length;
      });
    }, intervalMs);
    return () => window.clearTimeout(timer);
  }, [safeIdx, shouldAutoRotate, slides.length, slidesKey, intervalMs]);

  // Keep video playback synced with whichever slide is currently active
  useEffect(() => {
    for (const [idx, el] of videoRefs.current.entries()) {
      if (!el) continue;
      if (idx === safeIdx) {
        el.play?.().catch(() => {});
      } else {
        el.pause?.();
      }
    }
  }, [safeIdx, hydrated]);

  return (
    <section className="hero">
      <div className="hero-slides" aria-hidden="true">
        {slides.map((src, idx) => {
          const isActive = idx === safeIdx;
          const shouldRenderMedia = idx === 0 || isActive || hydrated;
          const isVid = isVideoMediaUrl(src);
          return (
            <div
              key={`${src}-${idx}`}
              className={`hero-slide ${isActive ? "active" : ""}`}
              style={{ opacity: isActive ? 1 : 0, zIndex: isActive ? 1 : 0 }}
            >
              {!shouldRenderMedia ? null : isVid ? (
                <video
                  ref={(el) => {
                    if (el) videoRefs.current.set(idx, el);
                    else videoRefs.current.delete(idx);
                  }}
                  className="hero-img hero-slide-media"
                  src={optimizeVideoUrl(src)}
                  autoPlay={isActive}
                  muted
                  loop
                  playsInline
                  preload={isActive ? "auto" : "metadata"}
                />
              ) : (
                <img
                  className={`hero-img hero-slide-media ${slides.length > 1 ? "hero-float-anim" : ""}`}
                  src={optimizeImageUrl(src, 1400)}
                  alt={idx === 0 ? storeName : ""}
                  fetchPriority={idx === 0 ? "high" : "low"}
                  loading="eager"
                  decoding="async"
                />
              )}
            </div>
          );
        })}
      </div>

      <div className="container">
        <div className="hero-content">
          {(() => {
            const rawEyebrow = String(hero.eyebrow || "").trim();
            const hasBrand = rawEyebrow.toLowerCase().includes(String(storeName || "Metal Canvas").toLowerCase());
            const eyebrowText = rawEyebrow
              ? hasBrand
                ? rawEyebrow
                : `${storeName} · ${rawEyebrow}`
              : storeName;
            return <span className="eyebrow fade-up">{eyebrowText}</span>;
          })()}
          <h1 className="fade-up d1">
            {hero.headingBefore}{" "}
            {hero.headingItalic && <em>{hero.headingItalic}</em>}{" "}
            {hero.headingAfter}
          </h1>
          {hero.subtitle && <p className="fade-up d2">{hero.subtitle}</p>}
          <div className="hero-actions fade-up d3">
            {hero.primaryCtaText && (
              <Link href={hero.primaryCtaHref || "/shop?category=ready-made"} className="btn btn-brass" id="hero-shop">
                {hero.primaryCtaText} <ArrowIcon size={18} />
              </Link>
            )}
            {hero.secondaryCtaText && (
              <Link href={hero.secondaryCtaHref || "/custom-design"} className="btn btn-ghost" id="hero-custom">
                {hero.secondaryCtaText}
              </Link>
            )}
          </div>
          {Array.isArray(hero.stats) && hero.stats.length > 0 && (
            <div className="hero-stats fade-up d3">
              {hero.stats.map((st, idx) => (
                <div key={idx}>
                  <strong>{st.value}</strong>
                  <span>{st.label}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {slides.length > 1 && (
        <div className="hero-controls" aria-label="Hero showcase controls">
          <div className="hero-dots" role="tablist" aria-label="Hero showcase slides">
            {slides.map((_, idx) => (
              <button
                key={idx}
                type="button"
                role="tab"
                aria-selected={idx === safeIdx}
                aria-label={`Show slide ${idx + 1} of ${slides.length}`}
                className={`hero-dot ${idx === safeIdx ? "active" : ""}`}
                onClick={() => setActiveIdx(idx)}
              />
            ))}
          </div>
          <button
            type="button"
            className="hero-pause-btn"
            id="hero-autoplay-toggle"
            onClick={() => setUserPaused((p) => !p)}
            aria-label={userPaused ? "Resume hero slideshow" : "Pause hero slideshow"}
            title={userPaused ? "Resume slideshow" : "Pause slideshow"}
          >
            {userPaused ? "▶" : "⏸"}
          </button>
        </div>
      )}
    </section>
  );
}

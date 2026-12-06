"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { isSafeMediaUrl, isVideoMediaUrl, optimizeImageUrl, optimizeVideoUrl } from "@/lib/store";
import { ArrowIcon } from "./Icons";

export default function HeroShowcase({ hero, storeName = "Metal Canvas" }) {
  const rawSlides = [hero?.image, ...(Array.isArray(hero?.images) ? hero.images : [])].filter(
    (u) => typeof u === "string" && u.trim() && isSafeMediaUrl(u)
  );
  const slides = rawSlides.length > 0 ? [...new Set(rawSlides)] : ["/images/metal_shelf.jpg"];

  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  const safeIdx = activeIdx < slides.length ? activeIdx : 0;
  const intervalMs = Math.max(2, Math.min(15, Number(hero?.intervalSeconds) || 5)) * 1000;
  const shouldAutoRotate = slides.length > 1 && hero?.autoRotate !== false && !paused;

  useEffect(() => {
    if (!shouldAutoRotate) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
      return;
    }
    const id = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % slides.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [shouldAutoRotate, slides.length, intervalMs]);

  return (
    <section
      className="hero"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="hero-slides" aria-hidden="true">
        {slides.map((src, idx) => {
          const isActive = idx === safeIdx;
          const isVid = isVideoMediaUrl(src);
          return (
            <div
              key={`${src}-${idx}`}
              className={`hero-slide ${isActive ? "active" : ""}`}
            >
              {isVid ? (
                <video
                  className="hero-img hero-slide-media"
                  src={optimizeVideoUrl(src)}
                  autoPlay
                  muted
                  loop
                  playsInline
                />
              ) : (
                <img
                  className={`hero-img hero-slide-media ${slides.length > 1 ? "hero-float-anim" : ""}`}
                  src={optimizeImageUrl(src, 1600)}
                  alt={idx === 0 ? storeName : ""}
                  fetchPriority={idx === 0 ? "high" : "auto"}
                  loading={idx === 0 ? "eager" : "lazy"}
                  decoding="async"
                />
              )}
            </div>
          );
        })}
      </div>

      <div className="container">
        <div className="hero-content">
          {hero.eyebrow && <span className="eyebrow fade-up">{hero.eyebrow}</span>}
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
      )}
    </section>
  );
}

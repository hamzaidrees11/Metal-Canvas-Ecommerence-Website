"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FONT_PRESETS, THEME_PRESETS } from "@/lib/site-content-defaults";
import { fetchJson } from "@/lib/fetch-safe";
import { isVideoMediaUrl, optimizeImageUrl } from "@/lib/store";
import BrandLogo from "./BrandLogo";

const TABS = [
  { id: "theme", label: "Logo, Theme & Banner" },
  { id: "fonts", label: "Fonts" },
  { id: "hero", label: "Hero Section" },
  { id: "dual", label: "Ready Made & Custom Cards" },
  { id: "workshop", label: "Trust Bar & Workshop" },
  { id: "sections", label: "Sections & Bottom CTA" },
  { id: "about", label: "About & Footer" },
  { id: "auth", label: "Login & Register" },
];

const LOGO_SHAPES = [
  { id: "none", label: "No Box" },
  { id: "circle", label: "Round Circle" },
  { id: "rounded", label: "Rounded Box" },
  { id: "pill", label: "Pill Capsule" },
  { id: "square", label: "Sharp Square" },
];

const LOGO_BGS = [
  { id: "transparent", label: "Transparent" },
  { id: "light", label: "White" },
  { id: "dark", label: "Charcoal" },
  { id: "brass", label: "Brass Gold" },
];

const LOGO_BORDERS = [
  { id: "none", label: "No Border" },
  { id: "subtle", label: "Subtle" },
  { id: "brass", label: "Brass Ring" },
  { id: "ink", label: "Dark Ring" },
];

const LOGO_FITS = [
  { id: "contain", label: "Fit Full Logo" },
  { id: "cover", label: "Fill / Zoom Box" },
];

function ImageField({ label, value, onChange, uploading, onUpload }) {
  return (
    <div className="field full" style={{ display: "grid", gap: "0.45rem" }}>
      <label>{label}</label>
      <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
        {value && (
          <img
            src={value}
            alt="Preview"
            style={{ width: 72, height: 54, objectFit: "cover", borderRadius: 6, border: "1px solid var(--line)" }}
          />
        )}
        <input className="input" style={{ flex: 1, minWidth: 200 }} value={value || ""} onChange={(e) => onChange(e.target.value)} />
        <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer" }}>
          {uploading ? "Uploading…" : "Upload photo"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            style={{ display: "none" }}
            disabled={uploading}
            onChange={onUpload}
          />
        </label>
      </div>
    </div>
  );
}

export default function AdminCustomizerClient({
  initialContent,
  storeName = "Metal Canvas",
  initialTab = "theme",
}) {
  const router = useRouter();
  const [content, setContent] = useState(initialContent);
  const validTab = TABS.some((t) => t.id === initialTab) ? initialTab : "theme";
  const [tab, setTab] = useState(validTab);
  const [uploadingKey, setUploadingKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [newHeroSlideUrl, setNewHeroSlideUrl] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [error, setError] = useState("");

  const activeFontKey = content.theme?.fontPreset && FONT_PRESETS[content.theme.fontPreset] ? content.theme.fontPreset : "inter";
  const activeFont = FONT_PRESETS[activeFontKey] || FONT_PRESETS.inter;

  // Live instant preview on the browser document whenever admin picks a font preset to verify
  useEffect(() => {
    const root = document.documentElement;
    const prevDisplay = root.style.getPropertyValue("--font-display");
    const prevBody = root.style.getPropertyValue("--font-body");
    const prevWeight = root.style.getPropertyValue("--heading-weight");
    const prevTrack = root.style.getPropertyValue("--heading-tracking");

    root.style.setProperty("--font-display", activeFont.display);
    root.style.setProperty("--font-body", activeFont.body);
    root.style.setProperty("--heading-weight", activeFont.headingWeight);
    root.style.setProperty("--heading-tracking", activeFont.headingTracking);

    return () => {
      if (prevDisplay) root.style.setProperty("--font-display", prevDisplay);
      if (prevBody) root.style.setProperty("--font-body", prevBody);
      if (prevWeight) root.style.setProperty("--heading-weight", prevWeight);
      if (prevTrack) root.style.setProperty("--heading-tracking", prevTrack);
    };
  }, [activeFont.display, activeFont.body, activeFont.headingWeight, activeFont.headingTracking]);

  function updateSection(section, key, val) {
    setContent((prev) => ({ ...prev, [section]: { ...prev[section], [key]: val } }));
  }

  function updateNested(section, sub, key, val) {
    setContent((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        [sub]: { ...prev[section][sub], [key]: val },
      },
    }));
  }

  function updateListItem(section, listKey, idx, field, val) {
    setContent((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        [listKey]: prev[section][listKey].map((item, i) => (i === idx ? { ...item, [field]: val } : item)),
      },
    }));
  }

  async function uploadPhoto(file, onDone, key) {
    if (!file) return;
    setUploadingKey(key);
    setError("");
    const fd = new FormData();
    fd.append("file", file);
    const isVid = String(file.type || "").startsWith("video/");
    const { ok, data, error: reqErr } = await fetchJson("/api/upload", {
      method: "POST",
      body: fd,
      timeoutMs: isVid ? 90_000 : 30_000,
    });
    setUploadingKey("");
    if (!ok) return setError(reqErr || "Upload failed.");
    onDone(data.url);
  }

  async function uploadHeroSlides(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    setUploadingKey("hero-slides");
    setError("");
    const added = [];
    for (const file of files) {
      const fd = new FormData();
      fd.append("file", file);
      const isVid = String(file.type || "").startsWith("video/");
      const { ok, data, error: reqErr } = await fetchJson("/api/upload", {
        method: "POST",
        body: fd,
        timeoutMs: isVid ? 90_000 : 30_000,
      });
      if (!ok) {
        setError(reqErr || "Upload failed.");
        break;
      }
      if (data?.url) added.push(data.url);
    }
    setUploadingKey("");
    if (added.length > 0) {
      setContent((prev) => ({
        ...prev,
        hero: {
          ...prev.hero,
          images: [...new Set([...(Array.isArray(prev.hero?.images) ? prev.hero.images : []), ...added])],
        },
      }));
    }
  }

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setStatusMsg("");
    setError("");
    const { ok, data, error: reqErr } = await fetchJson("/api/site-content", {
      method: "PUT",
      body: JSON.stringify({ content }),
    });
    setSaving(false);
    if (!ok) return setError(reqErr || "Could not save changes.");
    setContent(data.content);
    setStatusMsg("All page customizations saved & live across your website!");
    router.refresh();
  }

  async function resetDefaults() {
    if (!confirm("Reset all page text, images, section toggles, and theme back to defaults?")) return;
    setSaving(true);
    setError("");
    const { ok, data, error: reqErr } = await fetchJson("/api/site-content", {
      method: "PUT",
      body: JSON.stringify({ reset: true }),
    });
    setSaving(false);
    if (!ok) return setError(reqErr || "Could not reset defaults.");
    setContent(data.content);
    setStatusMsg("Reset to default website design.");
    router.refresh();
  }

  return (
    <form onSubmit={save} style={{ display: "grid", gap: "1.25rem", maxWidth: 940 }}>
      <div className="customizer-tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`customizer-tab ${tab === t.id ? "active" : ""}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "theme" && (
        <section className="panel" style={{ display: "grid", gap: "1.25rem" }}>
          <div style={{ display: "grid", gap: "0.95rem", paddingBottom: "1.15rem", borderBottom: "1px solid var(--line)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
              <div>
                <h2 style={{ fontSize: "1.25rem", margin: 0 }}>Website Logo &amp; Branding</h2>
                <p className="muted" style={{ margin: "0.25rem 0 0", fontSize: "0.9rem" }}>
                  Upload a PNG, WebP, or JPG logo — updates your Header, Footer, and Order Invoices automatically.
                </p>
              </div>
              {content.brand?.logoUrl && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  id="cz-logo-reset"
                  onClick={() => updateSection("brand", "logoUrl", "")}
                >
                  Use default M icon
                </button>
              )}
            </div>

            <div className="logo-preview-grid" aria-label="Live logo previews">
              <div className="logo-preview-box">
                <span className="muted" style={{ fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "0.1em" }}>
                  Header preview
                </span>
                <div className="logo" style={{ marginTop: "0.35rem" }}>
                  <BrandLogo brand={content.brand} storeName={storeName} />
                </div>
              </div>
              <div className="logo-preview-box logo-preview-dark">
                <span style={{ fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "0.1em", opacity: 0.7 }}>
                  Footer preview
                </span>
                <div className="logo" style={{ marginTop: "0.35rem", color: "#fff" }}>
                  <BrandLogo brand={content.brand} storeName={storeName} />
                </div>
              </div>
            </div>

            <ImageField
              label="Website logo image (transparent PNG recommended)"
              value={content.brand?.logoUrl}
              onChange={(url) => updateSection("brand", "logoUrl", url)}
              uploading={uploadingKey === "brand-logo"}
              onUpload={(e) =>
                uploadPhoto(e.target.files?.[0], (url) => updateSection("brand", "logoUrl", url), "brand-logo")
              }
            />

            <div className="form-grid" style={{ alignItems: "start" }}>
              <div className="field full">
                <label>Logo frame shape</label>
                <div className="logo-option-pills" role="group" aria-label="Logo shape">
                  {LOGO_SHAPES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      id={`cz-logo-shape-${s.id}`}
                      className={`logo-option-pill ${(content.brand?.logoShape || "none") === s.id ? "active" : ""}`}
                      onClick={() => updateSection("brand", "logoShape", s.id)}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label>Box background</label>
                <div className="logo-option-pills" role="group" aria-label="Logo background">
                  {LOGO_BGS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      className={`logo-option-pill ${(content.brand?.logoBg || "transparent") === b.id ? "active" : ""}`}
                      onClick={() => updateSection("brand", "logoBg", b.id)}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label>Border ring</label>
                <div className="logo-option-pills" role="group" aria-label="Logo border">
                  {LOGO_BORDERS.map((bd) => (
                    <button
                      key={bd.id}
                      type="button"
                      className={`logo-option-pill ${(content.brand?.logoBorder || "none") === bd.id ? "active" : ""}`}
                      onClick={() => updateSection("brand", "logoBorder", bd.id)}
                    >
                      {bd.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label>Image fit inside box</label>
                <div className="logo-option-pills" role="group" aria-label="Logo image fit">
                  {LOGO_FITS.map((ft) => (
                    <button
                      key={ft.id}
                      type="button"
                      className={`logo-option-pill ${(content.brand?.logoFit || "contain") === ft.id ? "active" : ""}`}
                      onClick={() => updateSection("brand", "logoFit", ft.id)}
                    >
                      {ft.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label htmlFor="cz-logo-height">
                  Logo height: <strong>{content.brand?.logoHeight || 38}px</strong>
                </label>
                <input
                  id="cz-logo-height"
                  type="range"
                  min={24}
                  max={68}
                  step={2}
                  value={content.brand?.logoHeight || 38}
                  onChange={(e) => updateSection("brand", "logoHeight", Number(e.target.value))}
                  style={{ accentColor: "var(--brass)", cursor: "pointer" }}
                />
              </div>

              <div className="field">
                <label htmlFor="cz-logo-padding">
                  Inner padding: <strong>{content.brand?.logoPadding ?? 4}px</strong>
                </label>
                <input
                  id="cz-logo-padding"
                  type="range"
                  min={0}
                  max={14}
                  step={1}
                  value={content.brand?.logoPadding ?? 4}
                  onChange={(e) => updateSection("brand", "logoPadding", Number(e.target.value))}
                  style={{ accentColor: "var(--brass)", cursor: "pointer" }}
                />
              </div>

              <div className="field">
                <label htmlFor="cz-logo-tagline">Small tagline under store name (optional)</label>
                <input
                  id="cz-logo-tagline"
                  className="input"
                  placeholder="e.g. LAHORE METAL STUDIO"
                  maxLength={34}
                  value={content.brand?.logoTagline || ""}
                  onChange={(e) => updateSection("brand", "logoTagline", e.target.value)}
                />
              </div>

              <div className="field full" style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap", paddingTop: "0.25rem" }}>
                <label className="checkbox">
                  <input
                    id="cz-logo-show-name"
                    type="checkbox"
                    checked={content.brand?.showNameWithLogo !== false}
                    onChange={(e) => updateSection("brand", "showNameWithLogo", e.target.checked)}
                  />
                  Show store name text beside uploaded logo
                </label>
                <label className="checkbox">
                  <input
                    id="cz-logo-shadow"
                    type="checkbox"
                    checked={Boolean(content.brand?.logoShadow)}
                    onChange={(e) => updateSection("brand", "logoShadow", e.target.checked)}
                  />
                  Soft drop shadow on logo frame
                </label>
              </div>
            </div>
          </div>

          <div>
            <h2 style={{ fontSize: "1.25rem", margin: 0 }}>Website Color Theme</h2>
            <p className="muted" style={{ margin: "0.25rem 0 0", fontSize: "0.9rem" }}>
              Instantly changes accent colors, surfaces, and dark sections across the entire store.
            </p>
          </div>
          <div className="theme-swatch-grid">
            {Object.entries(THEME_PRESETS).map(([key, preset]) => (
              <button
                key={key}
                type="button"
                className={`theme-swatch ${content.theme.preset === key ? "active" : ""}`}
                onClick={() => updateSection("theme", "preset", key)}
              >
                <span className="theme-dot" style={{ background: preset.brass }} />
                <span>{preset.label}</span>
              </button>
            ))}
          </div>

          <div style={{ borderTop: "1px solid var(--line)", paddingTop: "1.1rem", display: "grid", gap: "0.85rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
              <div>
                <h2 style={{ fontSize: "1.25rem", margin: 0 }}>Website Font Style</h2>
                <p className="muted" style={{ margin: "0.25rem 0 0", fontSize: "0.88rem" }}>
                  Currently active: <strong>{activeFont.label}</strong>
                </p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTab("fonts")}>
                Change &amp; Preview Fonts →
              </button>
            </div>
          </div>

          <div style={{ borderTop: "1px solid var(--line)", paddingTop: "1.1rem", display: "grid", gap: "0.85rem" }}>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={content.announcement.show}
                onChange={(e) => updateSection("announcement", "show", e.target.checked)}
              />
              Show top announcement bar
            </label>
            <div className="field">
              <label htmlFor="cz-announce">Top announcement bar text</label>
              <input
                id="cz-announce"
                className="input"
                value={content.announcement.text}
                onChange={(e) => updateSection("announcement", "text", e.target.value)}
              />
            </div>
          </div>
        </section>
      )}

      {tab === "fonts" && (
        <section className="panel" id="cz-fonts-panel" style={{ display: "grid", gap: "1.25rem" }}>
          <div>
            <span className="eyebrow">Typography &amp; Readability</span>
            <h2 style={{ fontSize: "1.35rem", margin: "0.25rem 0 0" }}>Website Fonts Studio</h2>
            <p className="muted" style={{ margin: "0.3rem 0 0", fontSize: "0.9rem" }}>
              Choose a clean, high-readability font for your entire website (headings, menu, product cards, prices, and checkout).
              Click any font to preview the overall look live right away, then click <strong>Save all page changes</strong> to apply across the store.
            </p>
          </div>

          <div className="font-preset-grid" role="radiogroup" aria-label="Website font preset">
            {Object.entries(FONT_PRESETS).map(([key, fp]) => {
              const selected = activeFontKey === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  id={`cz-font-${key}`}
                  className={`font-preset-card ${selected ? "active" : ""}`}
                  onClick={() => updateSection("theme", "fontPreset", key)}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.4rem" }}>
                    <span className="eyebrow" style={{ fontSize: "0.66rem" }}>{fp.category}</span>
                    {selected && <span className="badge badge-PAID">Selected</span>}
                  </div>
                  <strong
                    style={{
                      fontFamily: fp.display,
                      fontWeight: Number(fp.headingWeight),
                      letterSpacing: fp.headingTracking,
                      fontSize: "1.22rem",
                      lineHeight: 1.2,
                      color: "var(--ink)",
                    }}
                  >
                    {storeName}
                  </strong>
                  <span style={{ fontFamily: fp.body, fontSize: "0.86rem", fontWeight: 600, color: "var(--ink-2)" }}>
                    {fp.label}
                  </span>
                  <span style={{ fontFamily: fp.body, fontSize: "0.78rem", color: "var(--muted)", lineHeight: 1.45 }}>
                    {fp.description}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            className="font-live-preview"
            id="cz-font-live-preview"
            style={{
              fontFamily: activeFont.body,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem", borderBottom: "1px solid var(--line)", paddingBottom: "0.75rem" }}>
              <span
                style={{
                  fontFamily: activeFont.display,
                  fontWeight: Number(activeFont.headingWeight),
                  letterSpacing: activeFont.headingTracking,
                  fontSize: "1.25rem",
                }}
              >
                {storeName}
              </span>
              <span style={{ display: "flex", gap: "1rem", fontSize: "0.86rem", color: "var(--ink-2)", fontWeight: 500 }}>
                <span>All Products</span>
                <span>Ready-Made</span>
                <span>Custom Order</span>
              </span>
              <span className="badge">Live Preview · {activeFont.sampleNames}</span>
            </div>

            <div style={{ display: "grid", gap: "0.45rem" }}>
              <span className="eyebrow">Live Website Look Verification</span>
              <h3
                style={{
                  fontFamily: activeFont.display,
                  fontWeight: Number(activeFont.headingWeight),
                  letterSpacing: activeFont.headingTracking,
                  fontSize: "clamp(1.35rem, 2.8vw, 2rem)",
                  margin: 0,
                }}
              >
                Handcrafted Metal Shelves &amp; Solid Wood Decor
              </h3>
              <p className="muted" style={{ fontFamily: activeFont.body, maxWidth: "60ch", fontSize: "0.94rem" }}>
                Clean, sharp typography makes product names, PKR prices, dimensions, and checkout forms effortless to read on every phone and laptop screen.
              </p>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "1rem",
                flexWrap: "wrap",
                padding: "0.9rem 1rem",
                borderRadius: "var(--radius)",
                background: "var(--surface)",
                border: "1px solid var(--line)",
              }}
            >
              <div>
                <div style={{ fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--muted)", fontWeight: 700 }}>
                  Ready-Made
                </div>
                <div
                  style={{
                    fontFamily: activeFont.display,
                    fontWeight: Number(activeFont.headingWeight),
                    fontSize: "1.06rem",
                    marginTop: "0.15rem",
                  }}
                >
                  Handmade Solid Wood Serving Tray
                </div>
                <div style={{ fontSize: "0.95rem", fontWeight: 700, marginTop: "0.2rem" }}>
                  Rs 4,500 <s style={{ color: "var(--muted)", fontWeight: 500, fontSize: "0.84rem", marginLeft: "0.35rem" }}>Rs 5,500</s>
                </div>
              </div>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <span className="btn btn-sm" style={{ pointerEvents: "none" }}>Add to cart</span>
                <span className="btn btn-brass btn-sm" style={{ pointerEvents: "none" }}>Checkout</span>
              </div>
            </div>
          </div>
        </section>
      )}

      {tab === "hero" && (
        <section className="panel" style={{ display: "grid", gap: "1rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ fontSize: "1.25rem", margin: 0 }}>Home Page Hero Banner</h2>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={content.hero.show}
                onChange={(e) => updateSection("hero", "show", e.target.checked)}
              />
              Show hero section
            </label>
          </div>
          <div className="form-grid">
            <div className="field full">
              <label>Small badge / eyebrow text</label>
              <input className="input" value={content.hero.eyebrow} onChange={(e) => updateSection("hero", "eyebrow", e.target.value)} />
            </div>
            <div className="field">
              <label>Heading (start)</label>
              <input className="input" value={content.hero.headingBefore} onChange={(e) => updateSection("hero", "headingBefore", e.target.value)} />
            </div>
            <div className="field">
              <label>Highlighted italic word</label>
              <input className="input" value={content.hero.headingItalic} onChange={(e) => updateSection("hero", "headingItalic", e.target.value)} />
            </div>
            <div className="field full">
              <label>Heading (ending)</label>
              <input className="input" value={content.hero.headingAfter} onChange={(e) => updateSection("hero", "headingAfter", e.target.value)} />
            </div>
            <div className="field full">
              <label>Subtitle paragraph</label>
              <textarea className="textarea" rows={3} value={content.hero.subtitle} onChange={(e) => updateSection("hero", "subtitle", e.target.value)} />
            </div>
            <ImageField
              label="Hero background image (Slide 1)"
              value={content.hero.image}
              onChange={(url) => updateSection("hero", "image", url)}
              uploading={uploadingKey === "hero"}
              onUpload={(e) => uploadPhoto(e.target.files?.[0], (url) => updateSection("hero", "image", url), "hero")}
            />

            <div className="field full" style={{ borderTop: "1px solid var(--line)", paddingTop: "0.9rem", display: "grid", gap: "0.65rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
                <div>
                  <strong style={{ fontSize: "0.92rem" }}>
                    Extra Hero Slideshow Photos / Videos ({(content.hero.images || []).length})
                  </strong>
                  <div className="muted" style={{ fontSize: "0.8rem" }}>
                    Add 1 or more extra photos here — the main Hero banner will smoothly cross-fade &amp; float between them automatically.
                  </div>
                </div>
                <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer" }}>
                  {uploadingKey === "hero-slides" ? "Uploading…" : "+ Upload Slides"}
                  <input
                    id="cz-hero-slides-upload"
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                    style={{ display: "none" }}
                    disabled={uploadingKey === "hero-slides"}
                    onChange={(e) => {
                      uploadHeroSlides(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>

              {Array.isArray(content.hero.images) && content.hero.images.length > 0 && (
                <div style={{ display: "flex", gap: "0.55rem", flexWrap: "wrap" }}>
                  {content.hero.images.map((url, sIdx) => (
                    <div key={`${url}-${sIdx}`} style={{ position: "relative" }}>
                      {isVideoMediaUrl(url) ? (
                        <video
                          src={url}
                          muted
                          playsInline
                          style={{ width: 84, height: 58, objectFit: "cover", borderRadius: 6, border: "1px solid var(--line)", background: "#111" }}
                        />
                      ) : (
                        <img
                          src={optimizeImageUrl(url, 220)}
                          alt={`Hero slide ${sIdx + 2}`}
                          style={{ width: 84, height: 58, objectFit: "cover", borderRadius: 6, border: "1px solid var(--line)" }}
                        />
                      )}
                      <span
                        style={{
                          position: "absolute",
                          left: 4,
                          bottom: 4,
                          padding: "1px 5px",
                          borderRadius: 4,
                          background: "rgba(15,13,11,0.75)",
                          color: "#fff",
                          fontSize: "0.66rem",
                          fontWeight: 700,
                        }}
                      >
                        #{sIdx + 2}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove slide ${sIdx + 2}`}
                        onClick={() =>
                          updateSection(
                            "hero",
                            "images",
                            content.hero.images.filter((_, i) => i !== sIdx)
                          )
                        }
                        style={{
                          position: "absolute",
                          top: -6,
                          right: -6,
                          width: 20,
                          height: 20,
                          borderRadius: "50%",
                          border: "none",
                          background: "var(--danger)",
                          color: "#fff",
                          cursor: "pointer",
                          fontSize: 12,
                        }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                <input
                  className="input"
                  style={{ flex: 1, minWidth: 200 }}
                  placeholder="Or paste extra slide photo / MP4 URL (e.g. /images/console_stand.jpg)"
                  value={newHeroSlideUrl}
                  onChange={(e) => setNewHeroSlideUrl(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    const clean = newHeroSlideUrl.trim();
                    if (!clean) return;
                    updateSection("hero", "images", [...new Set([...(content.hero.images || []), clean])]);
                    setNewHeroSlideUrl("");
                  }}
                >
                  Add slide
                </button>
              </div>

              <div style={{ display: "flex", gap: "1.25rem", alignItems: "center", flexWrap: "wrap" }}>
                <label className="checkbox">
                  <input
                    id="cz-hero-autorotate"
                    type="checkbox"
                    checked={content.hero.autoRotate !== false}
                    onChange={(e) => updateSection("hero", "autoRotate", e.target.checked)}
                  />
                  Auto-switch hero slides with floating animation
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", fontSize: "0.86rem" }}>
                  <span className="muted">Switch every:</span>
                  <select
                    id="cz-hero-interval"
                    className="select inline-select"
                    value={String(content.hero.intervalSeconds || 5)}
                    onChange={(e) => updateSection("hero", "intervalSeconds", Number(e.target.value))}
                  >
                    <option value="3">3 seconds</option>
                    <option value="4">4 seconds</option>
                    <option value="5">5 seconds</option>
                    <option value="7">7 seconds</option>
                    <option value="10">10 seconds</option>
                  </select>
                </label>
              </div>
            </div>
            <div className="field">
              <label>Primary button text</label>
              <input className="input" value={content.hero.primaryCtaText} onChange={(e) => updateSection("hero", "primaryCtaText", e.target.value)} />
            </div>
            <div className="field">
              <label>Primary button link</label>
              <input className="input" value={content.hero.primaryCtaHref} onChange={(e) => updateSection("hero", "primaryCtaHref", e.target.value)} />
            </div>
            <div className="field">
              <label>Secondary button text</label>
              <input className="input" value={content.hero.secondaryCtaText} onChange={(e) => updateSection("hero", "secondaryCtaText", e.target.value)} />
            </div>
            <div className="field">
              <label>Secondary button link</label>
              <input className="input" value={content.hero.secondaryCtaHref} onChange={(e) => updateSection("hero", "secondaryCtaHref", e.target.value)} />
            </div>
          </div>

          <div style={{ borderTop: "1px solid var(--line)", paddingTop: "1rem", display: "grid", gap: "0.65rem" }}>
            <strong>Hero Counter Stats (3 items)</strong>
            {content.hero.stats.map((st, idx) => (
              <div key={idx} style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr", gap: "0.6rem" }}>
                <input
                  className="input"
                  placeholder="Value (e.g. 12,000+)"
                  value={st.value}
                  onChange={(e) => updateListItem("hero", "stats", idx, "value", e.target.value)}
                />
                <input
                  className="input"
                  placeholder="Label (e.g. Pieces crafted)"
                  value={st.label}
                  onChange={(e) => updateListItem("hero", "stats", idx, "label", e.target.value)}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "dual" && (
        <section className="panel" style={{ display: "grid", gap: "1.25rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ fontSize: "1.25rem", margin: 0 }}>Ready Made vs. Custom Showcase Cards</h2>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={content.dualShowcase.show}
                onChange={(e) => updateSection("dualShowcase", "show", e.target.checked)}
              />
              Show section
            </label>
          </div>
          <div className="form-grid">
            <div className="field">
              <label>Section eyebrow</label>
              <input className="input" value={content.dualShowcase.eyebrow} onChange={(e) => updateSection("dualShowcase", "eyebrow", e.target.value)} />
            </div>
            <div className="field">
              <label>Section heading</label>
              <input className="input" value={content.dualShowcase.heading} onChange={(e) => updateSection("dualShowcase", "heading", e.target.value)} />
            </div>
          </div>

          <div style={{ borderTop: "1px solid var(--line)", paddingTop: "1rem", display: "grid", gap: "0.75rem" }}>
            <strong>Card 1: Ready Made</strong>
            <div className="form-grid">
              <div className="field">
                <label>Eyebrow</label>
                <input className="input" value={content.dualShowcase.readyCard.eyebrow} onChange={(e) => updateNested("dualShowcase", "readyCard", "eyebrow", e.target.value)} />
              </div>
              <div className="field">
                <label>Title</label>
                <input className="input" value={content.dualShowcase.readyCard.title} onChange={(e) => updateNested("dualShowcase", "readyCard", "title", e.target.value)} />
              </div>
              <div className="field full">
                <label>Description</label>
                <textarea className="textarea" rows={2} value={content.dualShowcase.readyCard.description} onChange={(e) => updateNested("dualShowcase", "readyCard", "description", e.target.value)} />
              </div>
              <div className="field">
                <label>Button text</label>
                <input className="input" value={content.dualShowcase.readyCard.buttonText} onChange={(e) => updateNested("dualShowcase", "readyCard", "buttonText", e.target.value)} />
              </div>
              <div className="field">
                <label>Button link</label>
                <input className="input" value={content.dualShowcase.readyCard.buttonHref} onChange={(e) => updateNested("dualShowcase", "readyCard", "buttonHref", e.target.value)} />
              </div>
              <ImageField
                label="Ready Made card photo"
                value={content.dualShowcase.readyCard.image}
                onChange={(url) => updateNested("dualShowcase", "readyCard", "image", url)}
                uploading={uploadingKey === "readyCard"}
                onUpload={(e) => uploadPhoto(e.target.files?.[0], (url) => updateNested("dualShowcase", "readyCard", "image", url), "readyCard")}
              />
            </div>
          </div>

          <div style={{ borderTop: "1px solid var(--line)", paddingTop: "1rem", display: "grid", gap: "0.75rem" }}>
            <strong>Card 2: Custom</strong>
            <div className="form-grid">
              <div className="field">
                <label>Eyebrow</label>
                <input className="input" value={content.dualShowcase.customCard.eyebrow} onChange={(e) => updateNested("dualShowcase", "customCard", "eyebrow", e.target.value)} />
              </div>
              <div className="field">
                <label>Title</label>
                <input className="input" value={content.dualShowcase.customCard.title} onChange={(e) => updateNested("dualShowcase", "customCard", "title", e.target.value)} />
              </div>
              <div className="field full">
                <label>Description</label>
                <textarea className="textarea" rows={2} value={content.dualShowcase.customCard.description} onChange={(e) => updateNested("dualShowcase", "customCard", "description", e.target.value)} />
              </div>
              <div className="field">
                <label>Button text</label>
                <input className="input" value={content.dualShowcase.customCard.buttonText} onChange={(e) => updateNested("dualShowcase", "customCard", "buttonText", e.target.value)} />
              </div>
              <div className="field">
                <label>Button link</label>
                <input className="input" value={content.dualShowcase.customCard.buttonHref} onChange={(e) => updateNested("dualShowcase", "customCard", "buttonHref", e.target.value)} />
              </div>
              <ImageField
                label="Custom card photo"
                value={content.dualShowcase.customCard.image}
                onChange={(url) => updateNested("dualShowcase", "customCard", "image", url)}
                uploading={uploadingKey === "customCard"}
                onUpload={(e) => uploadPhoto(e.target.files?.[0], (url) => updateNested("dualShowcase", "customCard", "image", url), "customCard")}
              />
            </div>
          </div>
        </section>
      )}

      {tab === "workshop" && (
        <section className="panel" style={{ display: "grid", gap: "1.25rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ fontSize: "1.25rem", margin: 0 }}>Trust Strip (4 Highlights)</h2>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={content.trust.show}
                onChange={(e) => updateSection("trust", "show", e.target.checked)}
              />
              Show trust strip
            </label>
          </div>
          <div style={{ display: "grid", gap: "0.65rem" }}>
            {content.trust.items.map((item, idx) => (
              <div key={idx} style={{ display: "grid", gridTemplateColumns: "1fr 1.5fr", gap: "0.6rem" }}>
                <input
                  className="input"
                  value={item.title}
                  onChange={(e) => updateListItem("trust", "items", idx, "title", e.target.value)}
                />
                <input
                  className="input"
                  value={item.subtitle}
                  onChange={(e) => updateListItem("trust", "items", idx, "subtitle", e.target.value)}
                />
              </div>
            ))}
          </div>

          <div style={{ borderTop: "1px solid var(--line)", paddingTop: "1.1rem", display: "grid", gap: "0.9rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ fontSize: "1.25rem", margin: 0 }}>Dark Workshop Section</h2>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={content.workshopSection.show}
                  onChange={(e) => updateSection("workshopSection", "show", e.target.checked)}
                />
                Show workshop section
              </label>
            </div>
            <div className="form-grid">
              <div className="field">
                <label>Eyebrow</label>
                <input className="input" value={content.workshopSection.eyebrow} onChange={(e) => updateSection("workshopSection", "eyebrow", e.target.value)} />
              </div>
              <div className="field">
                <label>Heading</label>
                <input className="input" value={content.workshopSection.heading} onChange={(e) => updateSection("workshopSection", "heading", e.target.value)} />
              </div>
              <div className="field full">
                <label>Lead paragraph</label>
                <textarea className="textarea" rows={2} value={content.workshopSection.lead} onChange={(e) => updateSection("workshopSection", "lead", e.target.value)} />
              </div>
              <ImageField
                label="Workshop showcase photo"
                value={content.workshopSection.image}
                onChange={(url) => updateSection("workshopSection", "image", url)}
                uploading={uploadingKey === "workshop"}
                onUpload={(e) => uploadPhoto(e.target.files?.[0], (url) => updateSection("workshopSection", "image", url), "workshop")}
              />
            </div>
            <strong>3 Process Steps</strong>
            {content.workshopSection.steps.map((step, idx) => (
              <div key={idx} style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: "0.6rem" }}>
                <input
                  className="input"
                  value={step.title}
                  onChange={(e) => updateListItem("workshopSection", "steps", idx, "title", e.target.value)}
                />
                <input
                  className="input"
                  value={step.description}
                  onChange={(e) => updateListItem("workshopSection", "steps", idx, "description", e.target.value)}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "sections" && (
        <section className="panel" style={{ display: "grid", gap: "1.25rem" }}>
          <h2 style={{ fontSize: "1.25rem", margin: 0 }}>Home Page Section Headings &amp; Visibility</h2>
          <div className="form-grid">
            <div className="field full">
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={content.categoriesSection.show}
                  onChange={(e) => updateSection("categoriesSection", "show", e.target.checked)}
                />
                Show Ready Made Sub-Categories Grid
              </label>
            </div>
            <div className="field">
              <label>Categories eyebrow</label>
              <input className="input" value={content.categoriesSection.eyebrow} onChange={(e) => updateSection("categoriesSection", "eyebrow", e.target.value)} />
            </div>
            <div className="field">
              <label>Categories heading</label>
              <input className="input" value={content.categoriesSection.heading} onChange={(e) => updateSection("categoriesSection", "heading", e.target.value)} />
            </div>

            <div className="field full" style={{ borderTop: "1px solid var(--line)", paddingTop: "0.75rem" }}>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={content.bestsellersSection.show}
                  onChange={(e) => updateSection("bestsellersSection", "show", e.target.checked)}
                />
                Show Featured Bestsellers Grid
              </label>
            </div>
            <div className="field">
              <label>Bestsellers eyebrow</label>
              <input className="input" value={content.bestsellersSection.eyebrow} onChange={(e) => updateSection("bestsellersSection", "eyebrow", e.target.value)} />
            </div>
            <div className="field">
              <label>Bestsellers heading</label>
              <input className="input" value={content.bestsellersSection.heading} onChange={(e) => updateSection("bestsellersSection", "heading", e.target.value)} />
            </div>

            <div className="field full" style={{ borderTop: "1px solid var(--line)", paddingTop: "0.75rem" }}>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={content.reviewsSection.show}
                  onChange={(e) => updateSection("reviewsSection", "show", e.target.checked)}
                />
                Show Customer Reviews Section
              </label>
            </div>
            <div className="field">
              <label>Reviews eyebrow</label>
              <input className="input" value={content.reviewsSection.eyebrow} onChange={(e) => updateSection("reviewsSection", "eyebrow", e.target.value)} />
            </div>
            <div className="field">
              <label>Reviews heading</label>
              <input className="input" value={content.reviewsSection.heading} onChange={(e) => updateSection("reviewsSection", "heading", e.target.value)} />
            </div>

            <div className="field full" style={{ borderTop: "1px solid var(--line)", paddingTop: "0.75rem", display: "flex", gap: "1.5rem", flexWrap: "wrap" }}>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={content.ctaBand.show}
                  onChange={(e) => updateSection("ctaBand", "show", e.target.checked)}
                />
                Show Bottom CTA Banner
              </label>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={content.ctaBand.showTrackButton !== false}
                  onChange={(e) => updateSection("ctaBand", "showTrackButton", e.target.checked)}
                />
                Include Track Order &amp; Quotes button in CTA Banner
              </label>
            </div>
            <div className="field">
              <label>CTA eyebrow</label>
              <input className="input" value={content.ctaBand.eyebrow} onChange={(e) => updateSection("ctaBand", "eyebrow", e.target.value)} />
            </div>
            <div className="field">
              <label>CTA heading</label>
              <input className="input" value={content.ctaBand.heading} onChange={(e) => updateSection("ctaBand", "heading", e.target.value)} />
            </div>
            <div className="field full">
              <label>CTA paragraph</label>
              <textarea className="textarea" rows={2} value={content.ctaBand.description} onChange={(e) => updateSection("ctaBand", "description", e.target.value)} />
            </div>
            <div className="field">
              <label>CTA button text</label>
              <input className="input" value={content.ctaBand.buttonText} onChange={(e) => updateSection("ctaBand", "buttonText", e.target.value)} />
            </div>
            <div className="field">
              <label>CTA button link</label>
              <input className="input" value={content.ctaBand.buttonHref} onChange={(e) => updateSection("ctaBand", "buttonHref", e.target.value)} />
            </div>
          </div>
        </section>
      )}

      {tab === "about" && (
        <section className="panel" style={{ display: "grid", gap: "1.25rem" }}>
          <h2 style={{ fontSize: "1.25rem", margin: 0 }}>About Page &amp; Footer Copy</h2>
          <div className="form-grid">
            <div className="field">
              <label>About eyebrow</label>
              <input className="input" value={content.aboutPage.eyebrow} onChange={(e) => updateSection("aboutPage", "eyebrow", e.target.value)} />
            </div>
            <div className="field">
              <label>About main heading</label>
              <input className="input" value={content.aboutPage.heading} onChange={(e) => updateSection("aboutPage", "heading", e.target.value)} />
            </div>
            <div className="field full">
              <label>About intro paragraph</label>
              <textarea className="textarea" rows={2} value={content.aboutPage.lead} onChange={(e) => updateSection("aboutPage", "lead", e.target.value)} />
            </div>
            <ImageField
              label="About page studio photo"
              value={content.aboutPage.image}
              onChange={(url) => updateSection("aboutPage", "image", url)}
              uploading={uploadingKey === "about"}
              onUpload={(e) => uploadPhoto(e.target.files?.[0], (url) => updateSection("aboutPage", "image", url), "about")}
            />
            <div className="field full">
              <label>Story Section 1 Heading</label>
              <input className="input" value={content.aboutPage.section1Title} onChange={(e) => updateSection("aboutPage", "section1Title", e.target.value)} />
            </div>
            <div className="field full">
              <label>Story Section 1 — Paragraph 1</label>
              <textarea className="textarea" rows={2} value={content.aboutPage.section1Body1} onChange={(e) => updateSection("aboutPage", "section1Body1", e.target.value)} />
            </div>
            <div className="field full">
              <label>Story Section 1 — Paragraph 2</label>
              <textarea className="textarea" rows={2} value={content.aboutPage.section1Body2} onChange={(e) => updateSection("aboutPage", "section1Body2", e.target.value)} />
            </div>
            <div className="field full">
              <label>Story Section 2 Heading</label>
              <input className="input" value={content.aboutPage.section2Title} onChange={(e) => updateSection("aboutPage", "section2Title", e.target.value)} />
            </div>
            <div className="field full">
              <label>Story Section 2 Paragraph</label>
              <textarea className="textarea" rows={2} value={content.aboutPage.section2Body} onChange={(e) => updateSection("aboutPage", "section2Body", e.target.value)} />
            </div>

            <div className="field full" style={{ borderTop: "1px solid var(--line)", paddingTop: "0.75rem" }}>
              <label>Footer brand description</label>
              <textarea className="textarea" rows={2} value={content.footer.description} onChange={(e) => updateSection("footer", "description", e.target.value)} />
            </div>
            <div className="field full">
              <label>Footer copyright suffix</label>
              <input className="input" value={content.footer.copyrightNote} onChange={(e) => updateSection("footer", "copyrightNote", e.target.value)} />
            </div>

            <div className="field full" style={{ borderTop: "1px solid var(--line)", paddingTop: "0.9rem" }}>
              <strong style={{ fontSize: "0.95rem" }}>Google Business &amp; Official Social Profiles (Brand SEO)</strong>
              <p className="muted" style={{ margin: "0.2rem 0 0", fontSize: "0.84rem" }}>
                Paste your verified Google Business Profile link and social pages — automatically added to Schema.org <code>sameAs</code> &amp; Footer so Google connects your brand name &ldquo;Metal Canvas&rdquo; to your website.
              </p>
            </div>
            <div className="field">
              <label htmlFor="cz-social-gbp">Google Business Profile URL</label>
              <input
                id="cz-social-gbp"
                className="input"
                type="url"
                placeholder="https://maps.google.com/?cid=..."
                value={content.social?.googleBusinessUrl || ""}
                onChange={(e) => updateSection("social", "googleBusinessUrl", e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="cz-social-fb">Facebook Page URL</label>
              <input
                id="cz-social-fb"
                className="input"
                type="url"
                placeholder="https://www.facebook.com/..."
                value={content.social?.facebookUrl || ""}
                onChange={(e) => updateSection("social", "facebookUrl", e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="cz-social-ig">Instagram Profile URL</label>
              <input
                id="cz-social-ig"
                className="input"
                type="url"
                placeholder="https://www.instagram.com/..."
                value={content.social?.instagramUrl || ""}
                onChange={(e) => updateSection("social", "instagramUrl", e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="cz-social-yt">YouTube Channel URL</label>
              <input
                id="cz-social-yt"
                className="input"
                type="url"
                placeholder="https://www.youtube.com/@..."
                value={content.social?.youtubeUrl || ""}
                onChange={(e) => updateSection("social", "youtubeUrl", e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="cz-social-tt">TikTok Profile URL</label>
              <input
                id="cz-social-tt"
                className="input"
                type="url"
                placeholder="https://www.tiktok.com/@..."
                value={content.social?.tiktokUrl || ""}
                onChange={(e) => updateSection("social", "tiktokUrl", e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="cz-social-pin">Pinterest Profile URL</label>
              <input
                id="cz-social-pin"
                className="input"
                type="url"
                placeholder="https://www.pinterest.com/..."
                value={content.social?.pinterestUrl || ""}
                onChange={(e) => updateSection("social", "pinterestUrl", e.target.value)}
              />
            </div>
          </div>
        </section>
      )}

      {tab === "auth" && (
        <section className="panel" style={{ display: "grid", gap: "1.25rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
            <h2 style={{ fontSize: "1.25rem", margin: 0 }}>Login &amp; Register Pages</h2>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <Link href="/login" target="_blank" className="btn btn-ghost btn-sm">
                Preview /login ↗
              </Link>
              <Link href="/register" target="_blank" className="btn btn-ghost btn-sm">
                Preview /register ↗
              </Link>
            </div>
          </div>

          <div className="form-grid">
            <div className="field full">
              <strong style={{ fontSize: "0.95rem" }}>Login Page (/login)</strong>
            </div>
            <ImageField
              label="Login page side photo"
              value={content.authPages?.loginImage}
              onChange={(url) => updateSection("authPages", "loginImage", url)}
              uploading={uploadingKey === "auth-login"}
              onUpload={(e) =>
                uploadPhoto(e.target.files?.[0], (url) => updateSection("authPages", "loginImage", url), "auth-login")
              }
            />
            <div className="field full">
              <label>Login page quote (shown over the photo)</label>
              <textarea
                className="textarea"
                rows={2}
                value={content.authPages?.loginQuote || ""}
                onChange={(e) => updateSection("authPages", "loginQuote", e.target.value)}
              />
            </div>
            <div className="field">
              <label>Login form eyebrow</label>
              <input
                className="input"
                value={content.authPages?.loginEyebrow || ""}
                onChange={(e) => updateSection("authPages", "loginEyebrow", e.target.value)}
              />
            </div>
            <div className="field">
              <label>Login form heading</label>
              <input
                className="input"
                value={content.authPages?.loginHeading || ""}
                onChange={(e) => updateSection("authPages", "loginHeading", e.target.value)}
              />
            </div>

            <div className="field full" style={{ borderTop: "1px solid var(--line)", paddingTop: "0.85rem" }}>
              <strong style={{ fontSize: "0.95rem" }}>Register Page (/register)</strong>
            </div>
            <ImageField
              label="Register page side photo"
              value={content.authPages?.registerImage}
              onChange={(url) => updateSection("authPages", "registerImage", url)}
              uploading={uploadingKey === "auth-register"}
              onUpload={(e) =>
                uploadPhoto(e.target.files?.[0], (url) => updateSection("authPages", "registerImage", url), "auth-register")
              }
            />
            <div className="field full">
              <label>Register page quote (shown over the photo)</label>
              <textarea
                className="textarea"
                rows={2}
                value={content.authPages?.registerQuote || ""}
                onChange={(e) => updateSection("authPages", "registerQuote", e.target.value)}
              />
            </div>
            <div className="field">
              <label>Register form eyebrow</label>
              <input
                className="input"
                value={content.authPages?.registerEyebrow || ""}
                onChange={(e) => updateSection("authPages", "registerEyebrow", e.target.value)}
              />
            </div>
            <div className="field">
              <label>Register form heading</label>
              <input
                className="input"
                value={content.authPages?.registerHeading || ""}
                onChange={(e) => updateSection("authPages", "registerHeading", e.target.value)}
              />
            </div>
          </div>
        </section>
      )}

      {error && <div className="alert alert-error">{error}</div>}
      {statusMsg && <div className="alert alert-success">{statusMsg}</div>}

      <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "center" }}>
        <button type="submit" className="btn btn-brass" disabled={saving || Boolean(uploadingKey)} id="cz-save">
          {saving ? "Saving…" : "Save all page changes"}
        </button>
        <Link href="/" target="_blank" className="btn btn-ghost">
          Preview live website ↗
        </Link>
        <button type="button" className="btn btn-danger btn-sm" style={{ marginLeft: "auto" }} onClick={resetDefaults} disabled={saving}>
          Reset to defaults
        </button>
      </div>
    </form>
  );
}

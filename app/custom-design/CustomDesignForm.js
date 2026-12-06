"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { CUSTOM_FINISHES, CUSTOM_ITEM_TYPES, isValidPakPhone } from "@/lib/store";
import { fetchJson, makeIdempotencyKey } from "@/lib/fetch-safe";

export default function CustomDesignForm({ user, initialType = "" }) {
  const [form, setForm] = useState({
    itemType: CUSTOM_ITEM_TYPES.includes(initialType) ? initialType : CUSTOM_ITEM_TYPES[0],
    dimensions: "",
    finish: CUSTOM_FINISHES[0],
    material: "Mild steel (1.5mm–2mm)",
    quantity: "1",
    budget: "",
    description: "",
    name: user?.name || "",
    phone: user?.phone || "",
    email: user?.email || "",
    city: user?.city || "",
  });
  const [images, setImages] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(null);
  const idemKeyRef = useRef("");

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function uploadRef(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (images.length >= 3) return setError("You can attach up to 3 reference photos.");
    setUploading(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload/custom", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Upload failed.");
      } else {
        setImages((prev) => [...prev, data.url]);
      }
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (submitting) return;
    setError("");
    if (!isValidPakPhone(form.phone)) return setError("Enter a valid Pakistani mobile number, e.g. 03001234567.");
    setSubmitting(true);
    if (!idemKeyRef.current) idemKeyRef.current = makeIdempotencyKey("cr");
    const { ok, data, error: reqErr } = await fetchJson("/api/custom-requests", {
      method: "POST",
      headers: { "Idempotency-Key": idemKeyRef.current },
      body: JSON.stringify({ ...form, quantity: Number(form.quantity || 1), referenceImgs: images }),
    });
    setSubmitting(false);
    if (!ok) return setError(reqErr || "Could not submit your custom design brief.");
    idemKeyRef.current = "";
    setCreated({ requestNo: data.requestNo, ...form });
  }

  if (created) {
    return (
      <div className="panel" style={{ maxWidth: 680, margin: "0 auto 3rem", textAlign: "center", display: "grid", gap: "1rem", padding: "2.25rem" }}>
        <span className="eyebrow">Request {created.requestNo} received</span>
        <h2 style={{ margin: 0, fontSize: "2rem" }}>Shukriya, {created.name.split(" ")[0]}!</h2>
        <p className="lead" style={{ margin: 0 }}>
          Our workshop has received your custom <strong>{created.itemType}</strong> brief. We&apos;ll upload your digital mockup &amp; PKR quote directly on the website and email you (<strong>{created.email}</strong>) within 24 hours. To start crafting, a <strong>mandatory 60% advance</strong> is paid online, and the remaining <strong>40% balance</strong> is paid once your product is ready before dispatch.
        </p>
        <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap", marginTop: "0.5rem" }}>
          <Link href={`/track?orderNo=${encodeURIComponent(created.requestNo)}`} className="btn btn-brass">
            Track &amp; Manage Request Online →
          </Link>
          {user && (
            <Link href="/account" className="btn btn-ghost">
              View in My Account
            </Link>
          )}
          <Link href="/shop" className="btn btn-ghost">
            Browse ready-made designs
          </Link>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setCreated(null);
              setImages([]);
              setForm((f) => ({ ...f, dimensions: "", description: "", budget: "" }));
            }}
          >
            Submit another design
          </button>
        </div>
      </div>
    );
  }

  return (
    <form className="contact-grid" onSubmit={submit}>
      <div style={{ display: "grid", gap: "1.25rem" }}>
        <section className="panel" style={{ display: "grid", gap: "1rem" }}>
          <h2 style={{ fontSize: "1.35rem", margin: 0 }}>1. What would you like us to craft?</h2>
          <div className="variant-pills" role="radiogroup" aria-label="Custom item type">
            {CUSTOM_ITEM_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                role="radio"
                aria-checked={form.itemType === type}
                className={`variant-pill ${form.itemType === type ? "selected" : ""}`}
                onClick={() => setForm((f) => ({ ...f, itemType: type }))}
              >
                {type}
              </button>
            ))}
          </div>

          <div className="form-grid" style={{ marginTop: "0.5rem" }}>
            <div className="field">
              <label htmlFor="cd-dim">Approximate dimensions (W × H × D)</label>
              <input
                id="cd-dim"
                className="input"
                placeholder="e.g. 48 × 12 × 8 in (or 4 × 2 ft)"
                value={form.dimensions}
                onChange={set("dimensions")}
              />
            </div>
            <div className="field">
              <label htmlFor="cd-finish">Preferred finish / wood combo</label>
              <select id="cd-finish" className="select" value={form.finish} onChange={set("finish")}>
                {CUSTOM_FINISHES.map((fin) => (
                  <option key={fin} value={fin}>
                    {fin}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="cd-qty">Quantity</label>
              <input id="cd-qty" type="number" min="1" max="500" className="input" value={form.quantity} onChange={set("quantity")} />
            </div>
            <div className="field">
              <label htmlFor="cd-budget">Target budget in PKR (optional)</label>
              <input id="cd-budget" className="input" placeholder="e.g. Rs 10,000 – 18,000" value={form.budget} onChange={set("budget")} />
            </div>
            <div className="field full">
              <label htmlFor="cd-desc">Describe your idea, style, shelves/tiers, or text *</label>
              <textarea
                id="cd-desc"
                className="textarea"
                rows={4}
                required
                minLength={10}
                placeholder="Tell us about your shelf layout, art piece concept, room wall space, mounting style, weight requirements, or custom text…"
                value={form.description}
                onChange={set("description")}
              />
            </div>
          </div>
        </section>

        <section className="panel" style={{ display: "grid", gap: "0.9rem" }}>
          <h2 style={{ fontSize: "1.35rem", margin: 0 }}>2. Upload reference photo, sketch or Pinterest idea</h2>
          <p className="muted" style={{ margin: 0, fontSize: "0.9rem" }}>
            Got a screenshot, rough hand sketch, or photo of your wall/space? Upload up to 3 images (JPG, PNG, WebP — max 5 MB each).
          </p>
          <input
            id="cd-upload"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={uploadRef}
            disabled={uploading || images.length >= 3}
          />
          {uploading && <span className="hint">Uploading photo…</span>}
          {images.length > 0 && (
            <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
              {images.map((url) => (
                <div key={url} className="custom-preview" style={{ padding: "0.35rem 0.6rem" }}>
                  <img src={url} alt="Reference upload" />
                  <button
                    type="button"
                    className="text-btn"
                    onClick={() => setImages((prev) => prev.filter((u) => u !== url))}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel" style={{ display: "grid", gap: "1rem" }}>
          <h2 style={{ fontSize: "1.35rem", margin: 0 }}>3. Where should we send your digital proof &amp; quote notification?</h2>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="cd-name">Full name *</label>
              <input id="cd-name" className="input" required value={form.name} onChange={set("name")} />
            </div>
            <div className="field">
              <label htmlFor="cd-phone">Mobile number *</label>
              <input id="cd-phone" className="input" required placeholder="03XX XXXXXXX" value={form.phone} onChange={set("phone")} />
            </div>
            <div className="field">
              <label htmlFor="cd-email">Email (for live proof &amp; quote alerts) *</label>
              <input id="cd-email" type="email" className="input" required value={form.email} onChange={set("email")} />
            </div>
            <div className="field">
              <label htmlFor="cd-city">City (for delivery estimate) *</label>
              <input id="cd-city" className="input" required placeholder="e.g. Lahore, Karachi, Islamabad" value={form.city} onChange={set("city")} />
            </div>
          </div>

          {error && <div className="alert alert-error">{error}</div>}

          <button type="submit" className="btn btn-brass" disabled={submitting || uploading} id="cd-submit">
            {submitting ? "Sending your design brief…" : "Get free online quote & digital proof"}
          </button>
        </section>
      </div>

      <aside style={{ display: "grid", gap: "1.25rem", alignContent: "start" }}>
        <div className="panel" style={{ display: "grid", gap: "0.85rem" }}>
          <img
            src="/images/custom_craft.jpg"
            alt="Custom metalwork on our Lahore studio workbench"
            loading="lazy"
            decoding="async"
            style={{ width: "100%", borderRadius: "var(--radius-sm)", aspectRatio: "4 / 3", objectFit: "cover" }}
          />
          <h3 style={{ margin: 0, fontSize: "1.2rem" }}>100% Online Custom Process (60% / 40%)</h3>
          <ol style={{ margin: 0, paddingLeft: "1.2rem", display: "grid", gap: "0.5rem", color: "var(--ink-2)", fontSize: "0.92rem" }}>
            <li><strong>Share your idea:</strong> Pick item type, enter dimensions, and upload up to 3 photos or sketches.</li>
            <li><strong>Online proof &amp; quote:</strong> Within 24 hours we upload a digital proof &amp; transparent PKR quote and notify you by email.</li>
            <li><strong>60% mandatory advance:</strong> Approve your proof and pay <strong>60% advance online</strong> (Card, Easypaisa, or Bank Transfer) to begin workshop fabrication.</li>
            <li><strong>40% when ready &amp; dispatch:</strong> Once crafted, inspect your finished piece photo and pay the remaining <strong>40% balance online</strong> for tracked nationwide delivery.</li>
          </ol>
          <div className="demo-box" style={{ padding: "0.7rem 0.85rem", fontSize: "0.84rem" }}>
            <strong>Custom Payment Policy:</strong> Custom-made orders start processing only after the <strong>60% advance</strong> is confirmed. The final <strong>40%</strong> is paid when your product is ready prior to dispatch.
          </div>
        </div>

        <div className="panel" style={{ display: "grid", gap: "0.6rem" }}>
          <h3 style={{ margin: 0, fontSize: "1.1rem" }}>Already submitted a brief?</h3>
          <p className="muted" style={{ margin: 0, fontSize: "0.88rem" }}>
            Track status, inspect your uploaded digital proof, message our craftsmen, or approve &amp; pay directly online.
          </p>
          <Link href="/track" className="btn btn-ghost btn-block">
            Track &amp; Approve Custom Request →
          </Link>
        </div>
      </aside>
    </form>
  );
}

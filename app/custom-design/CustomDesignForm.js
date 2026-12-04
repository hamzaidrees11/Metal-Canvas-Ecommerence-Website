"use client";

import { useState } from "react";
import Link from "next/link";
import { CUSTOM_FINISHES, CUSTOM_ITEM_TYPES, isValidPakPhone } from "@/lib/store";

export default function CustomDesignForm({ user, settings, initialType = "" }) {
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
    setError("");
    if (!isValidPakPhone(form.phone)) return setError("Enter a valid Pakistani mobile number, e.g. 03001234567.");
    setSubmitting(true);
    const res = await fetch("/api/custom-requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, quantity: Number(form.quantity || 1), referenceImgs: images }),
    });
    const data = await res.json();
    setSubmitting(false);
    if (!res.ok) return setError(data.error || "Could not submit your custom design brief.");
    setCreated({ requestNo: data.requestNo, ...form });
  }

  if (created) {
    const waText = [
      `Assalam-o-Alaikum! Custom Design Request ${created.requestNo}`,
      `Item: ${created.itemType}`,
      created.dimensions ? `Size: ${created.dimensions}` : "",
      `Finish: ${created.finish}`,
      `Qty: ${created.quantity} · City: ${created.city}`,
      `Notes: ${created.description}`,
    ]
      .filter(Boolean)
      .join("\n");

    return (
      <div className="panel" style={{ maxWidth: 680, margin: "0 auto 3rem", textAlign: "center", display: "grid", gap: "1rem", padding: "2.25rem" }}>
        <span className="eyebrow">Request {created.requestNo} received</span>
        <h2 style={{ margin: 0, fontSize: "2rem" }}>Shukriya, {created.name.split(" ")[0]}!</h2>
        <p className="lead" style={{ margin: 0 }}>
          Our Lahore workshop has received your custom <strong>{created.itemType}</strong> brief. We&apos;ll prepare your digital mockup &amp; price quote and message you on WhatsApp (<strong>{created.phone}</strong>) within 24 hours.
        </p>
        <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap", marginTop: "0.5rem" }}>
          <a
            href={`https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(waText)}`}
            target="_blank"
            rel="noreferrer"
            className="btn btn-brass"
          >
            Fast-track on WhatsApp
          </a>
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
          <h2 style={{ fontSize: "1.35rem", margin: 0 }}>3. Where should we send your digital proof &amp; quote?</h2>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="cd-name">Full name *</label>
              <input id="cd-name" className="input" required value={form.name} onChange={set("name")} />
            </div>
            <div className="field">
              <label htmlFor="cd-phone">WhatsApp / Mobile *</label>
              <input id="cd-phone" className="input" required placeholder="03XX XXXXXXX" value={form.phone} onChange={set("phone")} />
            </div>
            <div className="field">
              <label htmlFor="cd-email">Email *</label>
              <input id="cd-email" type="email" className="input" required value={form.email} onChange={set("email")} />
            </div>
            <div className="field">
              <label htmlFor="cd-city">City (for delivery estimate) *</label>
              <input id="cd-city" className="input" required placeholder="e.g. Lahore, Karachi, Islamabad" value={form.city} onChange={set("city")} />
            </div>
          </div>

          {error && <div className="alert alert-error">{error}</div>}

          <button type="submit" className="btn btn-brass" disabled={submitting || uploading} id="cd-submit">
            {submitting ? "Sending your design brief…" : "Get free quote & digital proof"}
          </button>
        </section>
      </div>

      <aside style={{ display: "grid", gap: "1.25rem", alignContent: "start" }}>
        <div className="panel" style={{ display: "grid", gap: "0.85rem" }}>
          <img
            src="/images/custom_craft.jpg"
            alt="Custom metalwork on our Lahore studio workbench"
            style={{ width: "100%", borderRadius: "var(--radius-sm)", aspectRatio: "4 / 3", objectFit: "cover" }}
          />
          <h3 style={{ margin: 0, fontSize: "1.2rem" }}>How custom orders work</h3>
          <ol style={{ margin: 0, paddingLeft: "1.2rem", display: "grid", gap: "0.5rem", color: "var(--ink-2)", fontSize: "0.92rem" }}>
            <li><strong>Share your idea:</strong> Pick item type, enter dimensions, and upload any photo or rough sketch.</li>
            <li><strong>Free quote &amp; proof:</strong> Within 24 hours we send a transparent PKR price and digital drawing on WhatsApp.</li>
            <li><strong>Precision crafting:</strong> Once you approve, our Lahore workshop cuts, welds, and powder-coats your piece in 4–7 days.</li>
            <li><strong>Safe delivery:</strong> Foam-crated delivery to your doorstep anywhere in Pakistan.</li>
          </ol>
        </div>

        <div className="panel" style={{ display: "grid", gap: "0.6rem" }}>
          <h3 style={{ margin: 0, fontSize: "1.1rem" }}>Prefer to chat directly?</h3>
          <p className="muted" style={{ margin: 0, fontSize: "0.88rem" }}>
            Send your reference photo straight to our craftsman team on WhatsApp for quick sizing advice.
          </p>
          <a
            href={`https://wa.me/${settings.whatsapp}?text=${encodeURIComponent("Assalam-o-Alaikum, I want to order a custom metal shelf / art piece.")}`}
            target="_blank"
            rel="noreferrer"
            className="btn btn-ghost btn-block"
          >
            WhatsApp {settings.phone}
          </a>
        </div>
      </aside>
    </form>
  );
}

"use client";

import { useState } from "react";
import { formatPKR, optimizeImageUrl } from "@/lib/store";
import { fetchJson } from "@/lib/fetch-safe";

function makeBlankForm(prefill = null) {
  return {
    title: prefill?.title || "",
    details: prefill?.details || "",
    images: Array.isArray(prefill?.images) ? prefill.images.slice(0, 4) : [],
    dimensions: prefill?.dimensions || "",
    material: prefill?.material || "",
    finish: prefill?.finish || "",
    city: prefill?.city || "",
    price: prefill?.price ? String(prefill.price) : "",
    published: true,
  };
}

export default function AdminCustomShowcaseManager({
  items = [],
  prefill = null,
  onItemsChange,
  onClose,
}) {
  const [editingId, setEditingId] = useState("");
  const [form, setForm] = useState(() => makeBlankForm(prefill));
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(
    prefill?.title ? `Pre-filled from "${prefill.title}" — upload/review photos and click Add to Showcase.` : ""
  );

  function setField(key, val) {
    setForm((prev) => ({ ...prev, [key]: val }));
    if (error) setError("");
  }

  function startCreate() {
    setEditingId("");
    setForm(makeBlankForm(null));
    setError("");
    setNotice("");
  }

  function startEdit(item) {
    setEditingId(item.id);
    setForm({
      title: item.title || "",
      details: item.details || "",
      images: Array.isArray(item.images) ? [...item.images] : [],
      dimensions: item.dimensions || "",
      material: item.material || "",
      finish: item.finish || "",
      city: item.city || "",
      price: item.price ? String(item.price) : "",
      published: item.published !== false,
    });
    setError("");
    setNotice(`Editing "${item.title}"`);
    const el = document.getElementById("admin-showcase-form");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function uploadPhoto(e) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const slots = Math.max(0, 4 - form.images.length);
    const batch = files.slice(0, slots);
    if (batch.length === 0) {
      e.target.value = "";
      return;
    }

    setUploading(true);
    setError("");
    try {
      const uploaded = [];
      for (const file of batch) {
        const fd = new FormData();
        fd.append("file", file);
        const { ok, data, error: reqErr } = await fetchJson("/api/upload", {
          method: "POST",
          body: fd,
          timeoutMs: 30_000,
        });
        if (!ok) {
          setError(reqErr || "Photo upload failed. Please use JPG, PNG, or WebP (max 5 MB).");
          break;
        }
        uploaded.push(data.url);
      }
      if (uploaded.length > 0) {
        setForm((prev) => ({
          ...prev,
          images: [...prev.images, ...uploaded].slice(0, 4),
        }));
      }
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  function makeCover(idx) {
    setForm((prev) => {
      if (idx <= 0 || idx >= prev.images.length) return prev;
      const next = [...prev.images];
      const [picked] = next.splice(idx, 1);
      next.unshift(picked);
      return { ...prev, images: next };
    });
  }

  function removePhoto(idx) {
    setForm((prev) => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== idx),
    }));
  }

  async function submitForm(e) {
    e.preventDefault();
    if (saving || uploading) return;
    setError("");
    setNotice("");

    if (form.title.trim().length < 3) {
      return setError("Please enter a clear product / project title (at least 3 characters).");
    }
    if (form.details.trim().length < 5) {
      return setError("Please add craft details / description (at least 5 characters) for customers.");
    }
    if (form.images.length === 0) {
      return setError("Please upload at least 1 photo of the finished custom product.");
    }

    setSaving(true);
    const isEdit = Boolean(editingId);
    const { ok, data, error: reqErr } = await fetchJson("/api/admin/custom-showcase", {
      method: isEdit ? "PATCH" : "POST",
      body: JSON.stringify({
        ...(isEdit ? { id: editingId } : {}),
        title: form.title.trim(),
        details: form.details.trim(),
        images: form.images,
        dimensions: form.dimensions.trim(),
        material: form.material.trim(),
        finish: form.finish.trim(),
        city: form.city.trim(),
        price: form.price.trim() === "" ? null : Number(form.price),
        published: form.published,
      }),
    });
    setSaving(false);

    if (!ok) {
      return setError(reqErr || "Could not save showcase project.");
    }

    if (onItemsChange && Array.isArray(data?.items)) {
      onItemsChange(data.items);
    }
    setNotice(
      isEdit
        ? `✓ Updated "${data.item?.title}" on the Custom Design page showcase.`
        : `✓ Added "${data.item?.title}" — it is now live at the bottom of the Custom Design page!`
    );
    setEditingId("");
    setForm(makeBlankForm(null));
  }

  async function togglePublished(item) {
    if (busyId) return;
    setBusyId(item.id);
    setError("");
    const { ok, data, error: reqErr } = await fetchJson("/api/admin/custom-showcase", {
      method: "PATCH",
      body: JSON.stringify({ id: item.id, published: item.published === false }),
    });
    setBusyId("");
    if (!ok) return setError(reqErr || "Could not update visibility.");
    if (onItemsChange && Array.isArray(data?.items)) onItemsChange(data.items);
  }

  async function removeItem(item) {
    if (busyId) return;
    if (!confirm(`Remove "${item.title}" from the Completed Custom Projects Showcase?`)) return;
    setBusyId(item.id);
    setError("");
    const { ok, data, error: reqErr } = await fetchJson(
      `/api/admin/custom-showcase?id=${encodeURIComponent(item.id)}`,
      { method: "DELETE" }
    );
    setBusyId("");
    if (!ok) return setError(reqErr || "Could not delete project.");
    if (editingId === item.id) startCreate();
    if (onItemsChange && Array.isArray(data?.items)) onItemsChange(data.items);
  }

  const publishedCount = items.filter((it) => it.published !== false).length;

  return (
    <section className="panel external-order-creator" id="admin-custom-showcase-panel">
      <div className="external-creator-head">
        <div>
          <span className="eyebrow">Custom Design Page Portfolio · {publishedCount} Live</span>
          <h2 style={{ margin: "0.2rem 0 0", fontSize: "1.35rem" }}>
            Completed Custom Products Showcase Manager
          </h2>
          <p className="muted" style={{ margin: "0.3rem 0 0", fontSize: "0.88rem" }}>
            Upload photos and details of custom products your workshop has already crafted. Customers see these real
            completed pieces at the bottom of the <strong>Custom Design</strong> page to build trust before ordering.
          </p>
        </div>
        {onClose && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Close
          </button>
        )}
      </div>

      <form
        id="admin-showcase-form"
        onSubmit={submitForm}
        className="external-creator-block"
        style={{ marginTop: "1rem" }}
        noValidate
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
          <div className="custom-info-card-title" style={{ margin: 0 }}>
            {editingId ? "Edit Completed Project" : "Add New Completed Custom Product"}
          </div>
          {editingId && (
            <button type="button" className="text-btn" style={{ fontSize: "0.82rem" }} onClick={startCreate}>
              + Switch to Add New
            </button>
          )}
        </div>

        <div className="form-grid">
          <div className="field full">
            <label htmlFor="sc-photos">
              Finished Product Photos * ({form.images.length}/4 uploaded — JPG, PNG, WebP)
            </label>
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
              <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer" }}>
                {uploading ? "Uploading…" : form.images.length > 0 ? "+ Add More Photos" : "+ Upload Finished Photos"}
                <input
                  id="sc-photos"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={uploading || form.images.length >= 4}
                  onChange={uploadPhoto}
                  style={{ display: "none" }}
                />
              </label>
              <span className="hint" style={{ margin: 0 }}>
                First photo is used as the main showcase image (displayed cleanly without cropping).
              </span>
            </div>
            {form.images.length > 0 && (
              <div className="showcase-admin-thumbs">
                {form.images.map((url, idx) => (
                  <div key={url} className="showcase-admin-thumb-card">
                    <div className="showcase-admin-thumb-img">
                      <img src={optimizeImageUrl(url, 260)} alt={`Showcase upload ${idx + 1}`} />
                      {idx === 0 && <span className="showcase-cover-pill">Cover</span>}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: "0.35rem", flexWrap: "wrap" }}>
                      {idx > 0 ? (
                        <button type="button" className="text-btn" style={{ fontSize: "0.75rem" }} onClick={() => makeCover(idx)}>
                          Set Cover
                        </button>
                      ) : (
                        <span className="muted" style={{ fontSize: "0.74rem" }}>Main photo</span>
                      )}
                      <button
                        type="button"
                        className="text-btn"
                        style={{ color: "var(--danger)", fontSize: "0.75rem" }}
                        onClick={() => removePhoto(idx)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="field">
            <label htmlFor="sc-title">Completed Product Title *</label>
            <input
              id="sc-title"
              type="text"
              className="input"
              required
              maxLength={120}
              placeholder="e.g. Custom 5-Tier Matte Black Metal Bookshelf"
              value={form.title}
              onChange={(e) => setField("title", e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="sc-city">Delivered City (Optional)</label>
            <input
              id="sc-city"
              type="text"
              className="input"
              maxLength={60}
              placeholder="e.g. Lahore, Islamabad, Karachi"
              value={form.city}
              onChange={(e) => setField("city", e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="sc-dimensions">Size / Dimensions (Optional)</label>
            <input
              id="sc-dimensions"
              type="text"
              className="input"
              maxLength={80}
              placeholder="e.g. 6ft × 3ft × 12in"
              value={form.dimensions}
              onChange={(e) => setField("dimensions", e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="sc-material">Material (Optional)</label>
            <input
              id="sc-material"
              type="text"
              className="input"
              maxLength={80}
              placeholder="e.g. 18-Gauge Mild Steel & Walnut Wood"
              value={form.material}
              onChange={(e) => setField("material", e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="sc-finish">Finish / Coating (Optional)</label>
            <input
              id="sc-finish"
              type="text"
              className="input"
              maxLength={80}
              placeholder="e.g. Matte Black Powder Coat"
              value={form.finish}
              onChange={(e) => setField("finish", e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="sc-price">Approx. Price in PKR (Optional)</label>
            <input
              id="sc-price"
              type="number"
              min="0"
              step="1"
              className="input"
              placeholder="Leave blank to hide price"
              value={form.price}
              onChange={(e) => setField("price", e.target.value)}
            />
          </div>

          <div className="field full">
            <label htmlFor="sc-details">Product Details &amp; Craftsmanship Description *</label>
            <textarea
              id="sc-details"
              className="textarea"
              rows={3}
              required
              maxLength={1500}
              placeholder="Explain the metal gauge, welding finish, custom sizing, and how it was crafted for the client…"
              value={form.details}
              onChange={(e) => setField("details", e.target.value)}
            />
          </div>

          <div className="field full">
            <label className="checkbox">
              <input
                type="checkbox"
                checked={form.published}
                onChange={(e) => setField("published", e.target.checked)}
              />
              <span>Visible to customers at the bottom of the Custom Design page</span>
            </label>
          </div>
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="alert alert-success" role="status">
            {notice}
          </div>
        )}

        <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center" }}>
          <button
            type="submit"
            className="btn btn-brass btn-sm"
            id="save-showcase-item"
            disabled={saving || uploading}
          >
            {saving
              ? "Saving…"
              : editingId
              ? "Save Showcase Changes"
              : "+ Add to Completed Work Showcase"}
          </button>
          {editingId && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={startCreate}>
              Cancel Edit
            </button>
          )}
        </div>
      </form>

      {/* Saved Completed Projects List */}
      <div style={{ marginTop: "1.15rem", display: "grid", gap: "0.75rem" }}>
        <div className="custom-info-card-title" style={{ margin: 0 }}>
          Saved Completed Custom Products ({items.length})
        </div>

        {items.length === 0 ? (
          <p className="muted" style={{ fontSize: "0.88rem", margin: 0 }}>
            No completed custom products added yet. Upload your first finished workshop project above — it will appear
            automatically at the bottom of the Custom Design page.
          </p>
        ) : (
          <div className="showcase-admin-list">
            {items.map((it) => (
              <article key={it.id} className="showcase-admin-card">
                <div className="showcase-admin-card-media">
                  <img src={optimizeImageUrl(it.images[0], 360)} alt={it.title} loading="lazy" decoding="async" />
                  {it.images.length > 1 && (
                    <span className="showcase-photo-count">{it.images.length} photos</span>
                  )}
                </div>
                <div className="showcase-admin-card-body">
                  <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
                    <span className={`badge ${it.published !== false ? "badge-PAID" : "badge-CANCELLED"}`}>
                      {it.published !== false ? "Visible on Website" : "Hidden"}
                    </span>
                    {it.city && <span className="muted" style={{ fontSize: "0.78rem" }}>· {it.city}</span>}
                    {it.price > 0 && (
                      <strong className="price" style={{ fontSize: "0.84rem", marginLeft: "auto" }}>
                        {formatPKR(it.price)}
                      </strong>
                    )}
                  </div>
                  <h3 style={{ margin: "0.2rem 0 0", fontSize: "0.98rem" }}>{it.title}</h3>
                  <p className="muted" style={{ margin: 0, fontSize: "0.82rem", lineHeight: 1.45 }}>
                    {it.details}
                  </p>
                  {(it.dimensions || it.material || it.finish) && (
                    <div className="custom-spec-pills" style={{ marginTop: "0.2rem" }}>
                      {it.dimensions && <span><strong>Size:</strong> {it.dimensions}</span>}
                      {it.material && <span><strong>Material:</strong> {it.material}</span>}
                      {it.finish && <span><strong>Finish:</strong> {it.finish}</span>}
                    </div>
                  )}
                  <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap", marginTop: "auto", paddingTop: "0.4rem" }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => startEdit(it)}
                      disabled={busyId === it.id}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => togglePublished(it)}
                      disabled={busyId === it.id}
                    >
                      {it.published !== false ? "Hide" : "Show"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => removeItem(it)}
                      disabled={busyId === it.id}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

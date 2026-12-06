"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { isVideoMediaUrl, optimizeImageUrl, parseJsonArray, parseProductVariants } from "@/lib/store";
import {
  AVAILABILITY_OPTIONS,
  COLOR_OPTIONS,
  MATERIAL_OPTIONS,
  PLACEMENT_OPTIONS,
  ROOM_OPTIONS,
  SIZE_BUCKET_OPTIONS,
  parseStringList,
} from "@/lib/catalog-taxonomy";
import { fetchJson } from "@/lib/fetch-safe";
import DescriptionEditor from "./DescriptionEditor";

export default function ProductForm({ categories, product = null }) {
  const router = useRouter();
  const isEdit = Boolean(product);
  const [form, setForm] = useState({
    name: product?.name || "",
    description: product?.description || "",
    price: product?.price ?? "",
    comparePrice: product?.comparePrice ?? "",
    image: product?.image || "",
    material: product?.material || "1.5mm mild steel, powder coated",
    size: product?.size || "24 x 24 in",
    availability: product?.availability || "ready-made",
    sizeBucket: product?.sizeBucket || "Medium",
    materials: parseStringList(product?.materials),
    colors: parseStringList(product?.colors),
    placement: parseStringList(product?.placement),
    rooms: parseStringList(product?.rooms),
    searchKeywordsText: parseStringList(product?.searchKeywords).join(", "),
    stock: product?.stock ?? 10,
    categoryId: product?.categoryId ?? categories[0]?.id ?? "",
    customizable: product?.customizable ?? false,
    customPrompt: product?.customPrompt || "",
    allowCod: product?.allowCod ?? false,
    featured: product?.featured ?? false,
    active: product?.active ?? true,
  });
  const [gallery, setGallery] = useState(() => parseJsonArray(product?.images));
  const [newGalleryUrl, setNewGalleryUrl] = useState("");
  const [variants, setVariants] = useState(() => parseProductVariants(product?.variants));
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const set = (k) => (e) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [k]: value }));
  };

  function toggleTag(field, val) {
    setForm((f) => {
      const cur = Array.isArray(f[field]) ? f[field] : [];
      return {
        ...f,
        [field]: cur.includes(val) ? cur.filter((x) => x !== val) : [...cur, val],
      };
    });
  }

  async function uploadFile(e, target = "main") {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;
    setUploading(true);
    setError("");
    try {
      const toUpload = target === "main" ? [files[0]] : files;
      const uploadedUrls = [];
      for (const file of toUpload) {
        const fd = new FormData();
        fd.append("file", file);
        const isVid = String(file.type || "").startsWith("video/");
        const { ok, data, error: reqErr } = await fetchJson("/api/upload", {
          method: "POST",
          body: fd,
          timeoutMs: isVid ? 90_000 : 30_000,
        });
        if (!ok) {
          setError(reqErr || `Upload failed for ${file.name}.`);
          break;
        }
        if (data?.url) uploadedUrls.push(data.url);
      }
      if (uploadedUrls.length > 0) {
        if (target === "main") {
          setForm((f) => ({ ...f, image: uploadedUrls[0] }));
        } else {
          setGallery((g) => [...new Set([...g, ...uploadedUrls])]);
        }
      }
    } catch {
      setError("Network error while uploading media. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  function addVariant() {
    const allPhotos = [form.image, ...gallery].filter((u) => u && !isVideoMediaUrl(u));
    setVariants((v) => [
      ...v,
      {
        label: "",
        size: form.size || "24 x 24 in",
        finish: "Matte Black",
        image: allPhotos[v.length] || form.image || "",
        price: Number(form.price) || 5000,
        comparePrice: form.comparePrice ? Number(form.comparePrice) : "",
        stock: 10,
        availability: form.availability || "ready-made",
      },
    ]);
  }

  function updateVariant(idx, field, val) {
    setVariants((list) => list.map((item, i) => (i === idx ? { ...item, [field]: val } : item)));
  }

  function removeVariant(idx) {
    setVariants((list) => list.filter((_, i) => i !== idx));
  }

  async function submit(e) {
    e.preventDefault();
    setError("");
    setSaving(true);
    const cleanVariants = variants
      .filter((v) => String(v.label || "").trim() && Number(v.price) > 0)
      .map((v) => ({
        label: String(v.label).trim(),
        size: String(v.size || "").trim(),
        finish: String(v.finish || "").trim(),
        image: String(v.image || "").trim() || null,
        price: Number(v.price),
        comparePrice: v.comparePrice ? Number(v.comparePrice) : null,
        stock: Math.max(0, Number(v.stock || 0)),
        availability: v.availability === "made-to-order" ? "made-to-order" : "ready-made",
      }));

    const syncedStock =
      cleanVariants.length > 0 ? cleanVariants.reduce((sum, v) => sum + v.stock, 0) : Number(form.stock);

    const finalGallery = newGalleryUrl.trim()
      ? [...new Set([...gallery, newGalleryUrl.trim()])]
      : gallery;

    const url = isEdit ? `/api/products/${product.id}` : "/api/products";
    const { ok, error: reqErr } = await fetchJson(url, {
      method: isEdit ? "PUT" : "POST",
      body: JSON.stringify({
        ...form,
        searchKeywords: parseStringList(form.searchKeywordsText),
        images: finalGallery,
        variants: cleanVariants,
        price: Number(form.price),
        comparePrice: form.comparePrice ? Number(form.comparePrice) : null,
        stock: syncedStock,
        categoryId: Number(form.categoryId),
      }),
    });
    if (!ok) {
      setSaving(false);
      return setError(reqErr || "Could not save product.");
    }
    router.push("/admin/products");
    router.refresh();
  }

  return (
    <form className="admin-form" onSubmit={submit}>
      <div style={{ display: "grid", gap: "1.25rem" }}>
        <section className="panel">
          <div className="form-grid">
            <div className="field full">
              <label htmlFor="pf-name">Product name *</label>
              <input id="pf-name" className="input" required value={form.name} onChange={set("name")} />
            </div>
            <div className="field full">
              <DescriptionEditor
                id="pf-desc"
                value={form.description}
                onChange={(val) => setForm((f) => ({ ...f, description: val }))}
              />
            </div>
            <div className="field">
              <label htmlFor="pf-price">Base price (PKR) *</label>
              <input id="pf-price" className="input" type="number" min="1" required value={form.price} onChange={set("price")} />
            </div>
            <div className="field">
              <label htmlFor="pf-compare">Compare-at price (optional)</label>
              <input
                id="pf-compare"
                className="input"
                type="number"
                min="1"
                placeholder="Original price before discount"
                value={form.comparePrice}
                onChange={set("comparePrice")}
              />
            </div>
            <div className="field">
              <label htmlFor="pf-cat">Category / Sub-Category *</label>
              <select id="pf-cat" className="select" value={form.categoryId} onChange={set("categoryId")}>
                {(() => {
                  const mains = categories.filter((c) => !c.parentId);
                  if (mains.length === 0) {
                    return categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.parent ? `${c.parent.name} › ${c.name}` : c.name}
                      </option>
                    ));
                  }
                  return mains.map((m) => {
                    const subs = categories.filter((c) => c.parentId === m.id);
                    if (subs.length === 0) {
                      return (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      );
                    }
                    return (
                      <optgroup key={m.id} label={m.name}>
                        <option value={m.id}>{m.name} (General)</option>
                        {subs.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {m.name} › {sub.name}
                          </option>
                        ))}
                      </optgroup>
                    );
                  });
                })()}
              </select>
            </div>
            <div className="field">
              <label htmlFor="pf-stock">Stock {variants.length > 0 ? "(auto-summed from variants)" : "*"}</label>
              <input id="pf-stock" className="input" type="number" min="0" required value={form.stock} onChange={set("stock")} />
            </div>
            <div className="field">
              <label htmlFor="pf-material">Material</label>
              <input id="pf-material" className="input" value={form.material} onChange={set("material")} />
            </div>
            <div className="field">
              <label htmlFor="pf-size">Default size</label>
              <input id="pf-size" className="input" value={form.size} onChange={set("size")} />
            </div>
            <div className="field">
              <label htmlFor="pf-availability">Availability *</label>
              <select id="pf-availability" className="select" value={form.availability} onChange={set("availability")}>
                {AVAILABILITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="pf-size-bucket">Size bucket (filter)</label>
              <select id="pf-size-bucket" className="select" value={form.sizeBucket} onChange={set("sizeBucket")}>
                {SIZE_BUCKET_OPTIONS.map((sb) => (
                  <option key={sb} value={sb}>
                    {sb}
                  </option>
                ))}
              </select>
            </div>
            <div className="field full" style={{ borderTop: "1px solid var(--line)", paddingTop: "0.75rem" }}>
              <label>Materials (filter tags)</label>
              <div className="admin-tag-grid">
                {MATERIAL_OPTIONS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`admin-tag-chip ${form.materials.includes(m) ? "selected" : ""}`}
                    onClick={() => toggleTag("materials", m)}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
            <div className="field full">
              <label>Colors / Finishes (filter tags &amp; card swatches)</label>
              <div className="admin-tag-grid">
                {COLOR_OPTIONS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    className={`admin-tag-chip ${form.colors.includes(c.value) ? "selected" : ""}`}
                    onClick={() => toggleTag("colors", c.value)}
                  >
                    <span className="color-dot" style={{ background: c.hex }} aria-hidden="true" />
                    <span>{c.value}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="field full">
              <label>Placement / Mount Type (filter tags)</label>
              <div className="admin-tag-grid">
                {PLACEMENT_OPTIONS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={`admin-tag-chip ${form.placement.includes(p) ? "selected" : ""}`}
                    onClick={() => toggleTag("placement", p)}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
            <div className="field full">
              <label>Recommended Rooms / Use (filter tags)</label>
              <div className="admin-tag-grid">
                {ROOM_OPTIONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`admin-tag-chip ${form.rooms.includes(r) ? "selected" : ""}`}
                    onClick={() => toggleTag("rooms", r)}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
            <div className="field full">
              <label htmlFor="pf-search-keywords">Hidden Smart Search Keywords (comma-separated, incl. Roman Urdu)</label>
              <input
                id="pf-search-keywords"
                className="input"
                placeholder="e.g. kona shelf, wall stand, metal rack, loha rack, bookshelf, steel shelf"
                value={form.searchKeywordsText}
                onChange={set("searchKeywordsText")}
              />
              <span className="hint" style={{ margin: "0.2rem 0 0" }}>
                Not shown on storefront UI — helps shoppers find this item using everyday &amp; Roman Urdu search terms.
              </span>
            </div>
            <div className="field full" style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap", paddingTop: "0.5rem" }}>
              <label className="checkbox">
                <input type="checkbox" checked={form.featured} onChange={set("featured")} id="pf-featured" />
                Show on home page (bestseller)
              </label>
              <label className="checkbox">
                <input type="checkbox" checked={form.active} onChange={set("active")} id="pf-active" />
                Active in store
              </label>
              <label className="checkbox">
                <input type="checkbox" checked={form.customizable} onChange={set("customizable")} id="pf-customizable" />
                Allow customer text / photo customisation
              </label>
              <label className="checkbox">
                <input type="checkbox" checked={form.allowCod} onChange={set("allowCod")} id="pf-allow-cod" />
                Allow Cash on Delivery (COD)
              </label>
            </div>
            <div className="field full" style={{ marginTop: "-0.35rem" }}>
              <span className="hint" style={{ margin: 0 }}>
                {form.allowCod
                  ? "✓ Cash on Delivery (COD) is enabled for this product alongside Card, Easypaisa, and Bank Transfer."
                  : "Advance payment only: Cash on Delivery is disabled for this product — orders will only process after advance payment via Card, Easypaisa, or Bank Transfer."}
              </span>
            </div>
            {form.customizable && (
              <div className="field full">
                <label htmlFor="pf-custom-prompt">Customisation prompt shown to customer</label>
                <input
                  id="pf-custom-prompt"
                  className="input"
                  placeholder="e.g. Enter family name & house number, or upload your photo/logo"
                  value={form.customPrompt}
                  onChange={set("customPrompt")}
                />
              </div>
            )}
          </div>
        </section>

        <section className="panel" style={{ display: "grid", gap: "0.9rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.1rem" }}>Colour, Size &amp; Finish Variants (optional)</h3>
              <span className="muted" style={{ fontSize: "0.84rem" }}>
                Add named colours/finishes and link each variant to its matching uploaded photo so customers pick the exact colour at checkout.
              </span>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={addVariant}>
              + Add variant
            </button>
          </div>
          {variants.map((v, idx) => {
            const availablePhotos = [...new Set([form.image, ...gallery].filter((u) => u && !isVideoMediaUrl(u)))];
            return (
              <div key={idx} style={{ display: "grid", gap: "0.45rem", paddingBottom: "0.7rem", borderBottom: "1px solid var(--line)" }}>
                <div className="variant-editor-row">
                  <input
                    className="input"
                    placeholder="Colour / Label (e.g. Matte Black · Walnut)"
                    value={v.label}
                    onChange={(e) => updateVariant(idx, "label", e.target.value)}
                  />
                  <input
                    className="input"
                    placeholder="Size"
                    value={v.size}
                    onChange={(e) => updateVariant(idx, "size", e.target.value)}
                  />
                  <input
                    className="input"
                    placeholder="Colour / Finish"
                    value={v.finish}
                    onChange={(e) => updateVariant(idx, "finish", e.target.value)}
                  />
                  <input
                    className="input"
                    type="number"
                    min="1"
                    placeholder="Price"
                    value={v.price}
                    onChange={(e) => updateVariant(idx, "price", e.target.value)}
                  />
                  <input
                    className="input"
                    type="number"
                    min="1"
                    placeholder="Original (opt.)"
                    value={v.comparePrice ?? ""}
                    onChange={(e) => updateVariant(idx, "comparePrice", e.target.value)}
                  />
                  <input
                    className="input"
                    type="number"
                    min="0"
                    placeholder="Stock"
                    value={v.stock}
                    onChange={(e) => updateVariant(idx, "stock", e.target.value)}
                  />
                  <select
                    className="select"
                    aria-label="Variant availability"
                    value={v.availability || form.availability || "ready-made"}
                    onChange={(e) => updateVariant(idx, "availability", e.target.value)}
                  >
                    <option value="ready-made">Ready-Made</option>
                    <option value="made-to-order">Made-to-Order</option>
                  </select>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => removeVariant(idx)}>
                    ×
                  </button>
                </div>
                {availablePhotos.length > 0 && (
                  <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
                    <span className="muted" style={{ fontSize: "0.76rem" }}>Linked photo:</span>
                    {availablePhotos.map((pUrl, pIdx) => (
                      <button
                        key={pUrl}
                        type="button"
                        onClick={() => updateVariant(idx, "image", pUrl)}
                        className={`checkout-color-chip ${v.image === pUrl ? "selected" : ""}`}
                        style={{ minHeight: 34, padding: "0.15rem 0.4rem 0.15rem 0.15rem" }}
                      >
                        <img src={optimizeImageUrl(pUrl, 90)} alt="" style={{ width: 26, height: 26 }} />
                        <span>#{pIdx + 1}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      </div>

      <aside className="panel image-drop">
        <h3 style={{ fontSize: "1.1rem", marginBottom: 0 }}>Main product photo</h3>
        <div className="image-preview">
          {form.image ? <img src={optimizeImageUrl(form.image, 560)} alt="Preview" /> : <span>No image selected</span>}
        </div>
        <div className="field">
          <label htmlFor="pf-upload">Upload image (JPG, PNG, WebP)</label>
          <input id="pf-upload" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => uploadFile(e, "main")} disabled={uploading} />
          {uploading && <span className="hint">Uploading…</span>}
        </div>
        <div className="field">
          <label htmlFor="pf-image">Or paste image path / URL *</label>
          <input
            id="pf-image"
            className="input"
            required
            placeholder="/images/calligraphy_gold.jpg"
            value={form.image}
            onChange={set("image")}
          />
        </div>

        <div style={{ borderTop: "1px solid var(--line)", paddingTop: "0.85rem", display: "grid", gap: "0.65rem" }}>
          <h4 style={{ margin: 0, fontSize: "0.95rem" }}>Extra gallery photos &amp; videos ({gallery.length})</h4>
          {gallery.length > 0 && (
            <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
              {gallery.map((url, idx) => {
                const isVid = isVideoMediaUrl(url);
                return (
                  <div key={url} style={{ position: "relative" }}>
                    {isVid ? (
                      <video
                        src={url}
                        muted
                        playsInline
                        style={{
                          width: 64,
                          height: 56,
                          objectFit: "cover",
                          borderRadius: 6,
                          border: "1px solid var(--line)",
                          background: "#111",
                        }}
                      />
                    ) : (
                      <img
                        src={optimizeImageUrl(url, 180)}
                        alt=""
                        style={{ width: 56, height: 56, objectFit: "contain", background: "var(--surface)", borderRadius: 6, border: "1px solid var(--line)" }}
                      />
                    )}
                    <span
                      style={{
                        position: "absolute",
                        left: 3,
                        top: 3,
                        padding: "0 4px",
                        borderRadius: 4,
                        background: "rgba(15,13,11,0.8)",
                        color: "#fff",
                        fontSize: "0.62rem",
                        fontWeight: 700,
                      }}
                    >
                      #{idx + 2}
                    </span>
                    {isVid && (
                      <span
                        style={{
                          position: "absolute",
                          left: 3,
                          bottom: 3,
                          padding: "1px 4px",
                          borderRadius: 4,
                          background: "rgba(15,13,11,0.8)",
                          color: "#fff",
                          fontSize: "0.62rem",
                          fontWeight: 700,
                        }}
                      >
                        ▶ VID
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setGallery((g) => g.filter((u) => u !== url))}
                      style={{ position: "absolute", top: -6, right: -6, width: 20, height: 20, borderRadius: "50%", border: "none", background: "var(--danger)", color: "#fff", cursor: "pointer", fontSize: 12 }}
                      aria-label={isVid ? "Remove video" : "Remove photo"}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          <div className="field">
            <label htmlFor="pf-gallery-photos" style={{ fontSize: "0.82rem" }}>Upload extra photos (JPG, PNG, WebP)</label>
            <input
              id="pf-gallery-photos"
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => uploadFile(e, "gallery")}
              disabled={uploading}
            />
          </div>
          <div className="field">
            <label htmlFor="pf-gallery-videos" style={{ fontSize: "0.82rem" }}>Upload product video (MP4, WebM, MOV — max 25 MB)</label>
            <input
              id="pf-gallery-videos"
              type="file"
              multiple
              accept="video/mp4,video/webm,video/quicktime"
              onChange={(e) => uploadFile(e, "gallery")}
              disabled={uploading}
            />
          </div>
          <span className="hint" style={{ marginTop: "-0.25rem" }}>
            {uploading ? "Uploading media — videos may take a few seconds…" : "Select photos or product videos, then click Save changes below."}
          </span>
          <div style={{ display: "flex", gap: "0.4rem" }}>
            <input
              className="input"
              placeholder="/images/... or https://.../video.mp4"
              value={newGalleryUrl}
              onChange={(e) => setNewGalleryUrl(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                if (!newGalleryUrl.trim()) return;
                setGallery((g) => [...new Set([...g, newGalleryUrl.trim()])]);
                setNewGalleryUrl("");
              }}
            >
              Add
            </button>
          </div>
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        <button type="submit" className="btn btn-brass btn-block" disabled={saving || uploading} id="pf-submit">
          {saving ? "Saving…" : isEdit ? "Save changes" : "Create product"}
        </button>
        <Link href="/admin/products" className="btn btn-ghost btn-block">
          Cancel
        </Link>
      </aside>
    </form>
  );
}

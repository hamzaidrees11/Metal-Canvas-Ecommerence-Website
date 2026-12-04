"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AdminCategoriesClient({ initialCategories }) {
  const router = useRouter();
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: "", parentId: "", sortOrder: "0", description: "", image: "" });
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [reassignTo, setReassignTo] = useState("");

  const mainCategories = initialCategories.filter((c) => !c.parentId);

  // Order rows hierarchically: each Main category followed by its sub-categories
  const orderedRows = [];
  for (const main of mainCategories) {
    orderedRows.push({ ...main, isChild: false });
    const kids = initialCategories.filter((c) => c.parentId === main.id);
    for (const k of kids) orderedRows.push({ ...k, isChild: true, parentName: main.name });
  }
  // Any orphan just in case
  for (const c of initialCategories) {
    if (!orderedRows.some((r) => r.id === c.id)) orderedRows.push({ ...c, isChild: Boolean(c.parentId) });
  }

  function startEdit(c) {
    setEditing(c);
    setForm({
      name: c.name,
      parentId: c.parentId ? String(c.parentId) : "",
      sortOrder: String(c.sortOrder ?? 0),
      description: c.description || "",
      image: c.image || "",
    });
    setError("");
    setDeleteTarget(null);
  }

  function reset() {
    setEditing(null);
    setForm({ name: "", parentId: "", sortOrder: "0", description: "", image: "" });
    setError("");
  }

  async function uploadImage(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/upload", { method: "POST", body: fd });
    const data = await res.json();
    setUploading(false);
    if (!res.ok) return setError(data.error || "Upload failed.");
    setForm((f) => ({ ...f, image: data.url }));
  }

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const url = editing ? `/api/categories/${editing.id}` : "/api/categories";
    const res = await fetch(url, {
      method: editing ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        parentId: form.parentId ? Number(form.parentId) : null,
        sortOrder: Number(form.sortOrder || 0),
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) return setError(data.error || "Could not save category.");
    reset();
    router.refresh();
  }

  async function startDelete(c) {
    setError("");
    if (c._count.products > 0) {
      const other = initialCategories.find((x) => x.id !== c.id);
      setDeleteTarget(c);
      setReassignTo(other ? String(other.id) : "");
      return;
    }
    if (!confirm(`Delete category “${c.name}”?`)) return;
    const res = await fetch(`/api/categories/${c.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) return setError(data.error || "Could not delete category.");
    router.refresh();
  }

  async function confirmReassignDelete() {
    if (!deleteTarget || !reassignTo) return;
    setBusy(true);
    setError("");
    const res = await fetch(`/api/categories/${deleteTarget.id}?reassignTo=${encodeURIComponent(reassignTo)}`, {
      method: "DELETE",
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) return setError(data.error || "Could not delete category.");
    setDeleteTarget(null);
    router.refresh();
  }

  return (
    <div style={{ display: "grid", gap: "1.5rem" }}>
      <form className="panel" onSubmit={submit} style={{ display: "grid", gap: "0.9rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ fontSize: "1.2rem", margin: 0 }}>
            {editing ? `Edit “${editing.name}”` : "Create Main Category or Sub-Category"}
          </h2>
          {editing && (
            <button type="button" className="text-btn" onClick={reset}>
              Cancel edit
            </button>
          )}
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="cat-name">Category name *</label>
            <input
              id="cat-name"
              className="input"
              required
              placeholder="e.g. Decorative Shelves, Wall Mirrors…"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </div>
          <div className="field">
            <label htmlFor="cat-parent">Parent category</label>
            <select
              id="cat-parent"
              className="select"
              value={form.parentId}
              onChange={(e) => setForm((f) => ({ ...f, parentId: e.target.value }))}
            >
              <option value="">None (Main Top-Level Category)</option>
              {mainCategories
                .filter((m) => !editing || m.id !== editing.id)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    Sub-category under → {m.name}
                  </option>
                ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="cat-order">Display order (0, 1, 2…)</label>
            <input
              id="cat-order"
              type="number"
              className="input"
              value={form.sortOrder}
              onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))}
            />
          </div>
          <div className="field">
            <label htmlFor="cat-img">Cover image URL (or upload below)</label>
            <input
              id="cat-img"
              className="input"
              placeholder="/images/metal_shelf.jpg"
              value={form.image}
              onChange={(e) => setForm((f) => ({ ...f, image: e.target.value }))}
            />
          </div>
          <div className="field full">
            <label htmlFor="cat-desc">Description</label>
            <input
              id="cat-desc"
              className="input"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>
          <div className="field full">
            <label htmlFor="cat-file">Upload cover image</label>
            <input id="cat-file" type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadImage} disabled={uploading} />
          </div>
        </div>
        {error && <div className="alert alert-error">{error}</div>}
        <div>
          <button type="submit" className="btn btn-brass btn-sm" disabled={busy || uploading} id="cat-submit">
            {busy ? "Saving…" : editing ? "Save category" : "Create category"}
          </button>
        </div>
      </form>

      {deleteTarget && (
        <div className="panel" style={{ borderColor: "var(--danger)", display: "grid", gap: "0.75rem" }}>
          <strong>
            “{deleteTarget.name}” currently has {deleteTarget._count.products} product(s).
          </strong>
          <p className="muted" style={{ margin: 0, fontSize: "0.9rem" }}>
            Choose which category should receive those products before deleting “{deleteTarget.name}”:
          </p>
          <div style={{ display: "flex", gap: "0.65rem", flexWrap: "wrap", alignItems: "center" }}>
            <select className="select inline-select" value={reassignTo} onChange={(e) => setReassignTo(e.target.value)}>
              {orderedRows
                .filter((x) => x.id !== deleteTarget.id)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.isChild ? `${x.parentName} › ${x.name}` : x.name}
                  </option>
                ))}
            </select>
            <button type="button" className="btn btn-danger btn-sm" onClick={confirmReassignDelete} disabled={busy || !reassignTo}>
              Move products &amp; Delete
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDeleteTarget(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Category Hierarchy</th>
              <th>Type</th>
              <th>Slug</th>
              <th>Products</th>
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {orderedRows.map((c) => (
              <tr key={c.id} style={{ background: c.isChild ? undefined : "hsl(37 44% 50% / 0.05)" }}>
                <td>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", paddingLeft: c.isChild ? "1.6rem" : 0 }}>
                    {c.isChild && <span className="muted">↳</span>}
                    {c.image && <img src={c.image} alt="" className="thumb" />}
                    <div>
                      <strong>{c.name}</strong>
                      {c.description && <div className="muted" style={{ fontSize: "0.8rem" }}>{c.description}</div>}
                    </div>
                  </div>
                </td>
                <td>
                  {c.isChild ? (
                    <span className="badge">Sub of {c.parentName}</span>
                  ) : (
                    <span className="badge badge-DELIVERED">Main Category</span>
                  )}
                </td>
                <td className="muted">{c.slug}</td>
                <td>{c._count.products}</td>
                <td>
                  <div className="row-actions">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => startEdit(c)}>
                      Edit
                    </button>
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => startDelete(c)}>
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

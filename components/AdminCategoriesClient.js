"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AdminCategoriesClient({ initialCategories }) {
  const router = useRouter();
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: "", description: "", image: "" });
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function startEdit(c) {
    setEditing(c);
    setForm({ name: c.name, description: c.description || "", image: c.image || "" });
    setError("");
  }

  function reset() {
    setEditing(null);
    setForm({ name: "", description: "", image: "" });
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
      body: JSON.stringify(form),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) return setError(data.error || "Could not save category.");
    reset();
    router.refresh();
  }

  async function remove(c) {
    if (!confirm(`Delete category “${c.name}”?`)) return;
    setError("");
    const res = await fetch(`/api/categories/${c.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) return setError(data.error || "Could not delete category.");
    router.refresh();
  }

  return (
    <div style={{ display: "grid", gap: "1.5rem" }}>
      <form className="panel" onSubmit={submit} style={{ display: "grid", gap: "0.9rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ fontSize: "1.2rem", margin: 0 }}>{editing ? `Edit “${editing.name}”` : "Add new category"}</h2>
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
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </div>
          <div className="field">
            <label htmlFor="cat-img">Cover image URL (or upload below)</label>
            <input
              id="cat-img"
              className="input"
              placeholder="/images/calligraphy_gold.jpg"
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
          <button type="submit" className="btn btn-brass btn-sm" disabled={busy || uploading}>
            {busy ? "Saving…" : editing ? "Save category" : "Create category"}
          </button>
        </div>
      </form>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Category</th>
              <th>Slug</th>
              <th>Products</th>
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {initialCategories.map((c) => (
              <tr key={c.id}>
                <td>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                    {c.image && <img src={c.image} alt="" className="thumb" />}
                    <div>
                      <strong>{c.name}</strong>
                      {c.description && <div className="muted" style={{ fontSize: "0.8rem" }}>{c.description}</div>}
                    </div>
                  </div>
                </td>
                <td className="muted">{c.slug}</td>
                <td>{c._count.products}</td>
                <td>
                  <div className="row-actions">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => startEdit(c)}>
                      Edit
                    </button>
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(c)}>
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

"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { fetchJson } from "@/lib/fetch-safe";

export default function AdminCategoriesClient({ initialCategories, initialShowBrowseCategories = false }) {
  const router = useRouter();
  const formRef = useRef(null);
  const nameInputRef = useRef(null);
  const [categories, setCategories] = useState(initialCategories);
  const [showBrowse, setShowBrowse] = useState(Boolean(initialShowBrowseCategories));
  const [toggleBusy, setToggleBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: "", parentId: "", sortOrder: "0", description: "", image: "" });
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [reassignTo, setReassignTo] = useState("");
  const [showEmpty, setShowEmpty] = useState(false);

  const usedRows = categories.filter((c) => (c._count?.products || 0) > 0);
  const emptyRows = categories.filter((c) => (c._count?.products || 0) === 0);

  const mainCategories = categories
    .filter((c) => !c.parentId)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.id - b.id);

  // Order rows hierarchically: each Main category followed by its sub-categories
  const orderedRows = [];
  for (const main of mainCategories) {
    const kids = categories
      .filter((c) => c.parentId === main.id)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.id - b.id);
    orderedRows.push({ ...main, isChild: false, childCount: kids.length });
    for (const k of kids) orderedRows.push({ ...k, isChild: true, parentName: main.name, childCount: 0 });
  }
  // Any orphan just in case
  for (const c of categories) {
    if (!orderedRows.some((r) => r.id === c.id)) {
      orderedRows.push({ ...c, isChild: Boolean(c.parentId), childCount: 0 });
    }
  }

  const editingChildCount = editing ? categories.filter((c) => c.parentId === editing.id).length : 0;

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
    setStatusMsg("");
    setDeleteTarget(null);
    window.requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      nameInputRef.current?.focus();
    });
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
    const { ok, data, error: reqErr } = await fetchJson("/api/upload", { method: "POST", body: fd });
    setUploading(false);
    if (!ok) return setError(reqErr || "Upload failed.");
    setForm((f) => ({ ...f, image: data.url }));
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setError("");
    setStatusMsg("");
    setBusy(true);
    const url = editing ? `/api/categories/${editing.id}` : "/api/categories";
    const { ok, data, error: reqErr } = await fetchJson(url, {
      method: editing ? "PUT" : "POST",
      body: JSON.stringify({
        ...form,
        parentId: form.parentId ? Number(form.parentId) : null,
        sortOrder: Number(form.sortOrder || 0),
      }),
    });
    setBusy(false);
    if (!ok) return setError(reqErr || "Could not save category.");

    const saved = data?.category;
    if (saved) {
      setCategories((prev) =>
        editing ? prev.map((item) => (item.id === saved.id ? saved : item)) : [...prev, saved]
      );
    }
    const label = saved?.name || form.name;
    setStatusMsg(editing ? `✓ Saved changes to “${label}”.` : `✓ Created category “${label}”.`);
    reset();
    router.refresh();
  }

  async function startDelete(c) {
    setError("");
    setStatusMsg("");
    if ((c._count?.products || 0) > 0) {
      const other = categories.find((x) => x.id !== c.id);
      setDeleteTarget(c);
      setReassignTo(other ? String(other.id) : "");
      return;
    }
    if (!confirm(`Delete category “${c.name}”?`)) return;
    setBusy(true);
    const { ok, error: reqErr } = await fetchJson(`/api/categories/${c.id}`, { method: "DELETE" });
    setBusy(false);
    if (!ok) return setError(reqErr || "Could not delete category.");
    setCategories((prev) =>
      prev
        .filter((x) => x.id !== c.id)
        .map((x) => (x.parentId === c.id ? { ...x, parentId: null } : x))
    );
    if (editing?.id === c.id) reset();
    setStatusMsg(`Deleted “${c.name}”.`);
    router.refresh();
  }

  async function confirmReassignDelete() {
    if (!deleteTarget || !reassignTo) return;
    setBusy(true);
    setError("");
    setStatusMsg("");
    const { ok, error: reqErr } = await fetchJson(
      `/api/categories/${deleteTarget.id}?reassignTo=${encodeURIComponent(reassignTo)}`,
      { method: "DELETE" }
    );
    setBusy(false);
    if (!ok) return setError(reqErr || "Could not delete category.");
    const removedId = deleteTarget.id;
    const movedCount = deleteTarget._count?.products || 0;
    const targetIdNum = Number(reassignTo);
    setCategories((prev) =>
      prev
        .filter((x) => x.id !== removedId)
        .map((x) => {
          let next = x.parentId === removedId ? { ...x, parentId: null } : x;
          if (next.id === targetIdNum) {
            next = { ...next, _count: { products: (next._count?.products || 0) + movedCount } };
          }
          return next;
        })
    );
    if (editing?.id === removedId) reset();
    setStatusMsg(`Moved products and deleted “${deleteTarget.name}”.`);
    setDeleteTarget(null);
    router.refresh();
  }

  async function cleanEmptyCategories() {
    if (busy || emptyRows.length === 0) return;
    if (!confirm(`Delete all ${emptyRows.length} empty (0-product) categories? Your products will not be affected.`)) return;
    setBusy(true);
    setError("");
    setStatusMsg("");
    // Delete child categories before parent categories so no parent constraints interfere
    const targets = [
      ...emptyRows.filter((c) => Boolean(c.parentId)),
      ...emptyRows.filter((c) => !c.parentId),
    ];
    let deletedCount = 0;
    const deletedIds = new Set();
    for (const c of targets) {
      const { ok } = await fetchJson(`/api/categories/${c.id}`, { method: "DELETE" });
      if (ok) {
        deletedCount += 1;
        deletedIds.add(c.id);
      }
    }
    setBusy(false);
    if (deletedIds.size > 0) {
      setCategories((prev) =>
        prev
          .filter((x) => !deletedIds.has(x.id))
          .map((x) => (deletedIds.has(x.parentId) ? { ...x, parentId: null } : x))
      );
      setStatusMsg(`✓ Cleaned up ${deletedCount} empty unused categor${deletedCount === 1 ? "y" : "ies"}.`);
      router.refresh();
    } else {
      setError("Could not delete empty categories.");
    }
  }

  async function resetToAllProductsOnly() {
    if (busy) return;
    if (
      !confirm(
        'Move all existing products into a single "All Products" category and delete all other categories? Your products will NOT be deleted, and you can create new categories anytime later.'
      )
    ) {
      return;
    }
    setBusy(true);
    setError("");
    setStatusMsg("");
    const { ok, data, error: reqErr } = await fetchJson("/api/categories/reset", { method: "POST" });
    setBusy(false);
    if (!ok) return setError(reqErr || "Could not reset categories.");
    if (data?.category) {
      setCategories([data.category]);
    }
    reset();
    setDeleteTarget(null);
    setStatusMsg(
      `✓ Reset complete: removed ${data?.deletedCount || 0} old categories. Only “All Products” remains — add your own categories anytime!`
    );
    router.refresh();
  }

  const hasNonBaseCategories = categories.some((c) => c.slug !== "all-products");

  async function toggleBrowseCategories() {
    if (toggleBusy) return;
    const nextVal = !showBrowse;
    setToggleBusy(true);
    setError("");
    setStatusMsg("");
    const { ok, error: reqErr } = await fetchJson("/api/settings", {
      method: "PUT",
      body: JSON.stringify({ showBrowseCategories: nextVal }),
    });
    setToggleBusy(false);
    if (!ok) return setError(reqErr || "Could not update Browse by Category setting.");
    setShowBrowse(nextVal);
    setStatusMsg(
      nextVal
        ? "✓ Browse by Category is now ENABLED — it appears on the left side right before your products start."
        : "✓ Browse by Category is now HIDDEN across the entire website."
    );
    router.refresh();
  }

  const visibleRows = showEmpty || usedRows.length === 0 ? orderedRows : orderedRows.filter((r) => (r._count?.products || 0) > 0);

  return (
    <div style={{ display: "grid", gap: "1.5rem" }}>
      <div
        className="panel"
        id="cat-browse-toggle-card"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "1rem",
          flexWrap: "wrap",
          borderColor: showBrowse ? "var(--brass)" : undefined,
        }}
      >
        <div style={{ display: "grid", gap: "0.25rem", maxWidth: 620 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
            <strong style={{ fontSize: "1.02rem" }}>Storefront “Browse by Category” Button</strong>
            <span className={`badge ${showBrowse ? "badge-PAID" : "badge-PENDING"}`}>
              {showBrowse ? "ENABLED (VISIBLE)" : "HIDDEN (OFF)"}
            </span>
          </div>
          <p className="muted" style={{ margin: 0, fontSize: "0.86rem" }}>
            Keep this OFF while your catalog is small. Whenever you have more products &amp; categories, turn it ON and
            the <strong>☰ Browse by Category</strong> button will appear on the left side right before products start
            on your Shop &amp; Home product sections.
          </p>
        </div>
        <button
          type="button"
          className={`btn btn-sm ${showBrowse ? "btn-ghost" : "btn-brass"}`}
          id="cat-toggle-browse-btn"
          disabled={toggleBusy}
          onClick={toggleBrowseCategories}
        >
          {toggleBusy ? "Updating…" : showBrowse ? "Hide Browse by Category" : "Enable Browse by Category"}
        </button>
      </div>
      <form
        ref={formRef}
        className="panel"
        onSubmit={submit}
        style={{
          display: "grid",
          gap: "0.9rem",
          borderColor: editing ? "var(--brass)" : undefined,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
          <div>
            <h2 style={{ fontSize: "1.2rem", margin: 0 }}>
              {editing ? `Edit ${editing.parentId ? "Sub-Category" : "Main Category"}: “${editing.name}”` : "Create Main Category or Sub-Category"}
            </h2>
            {editing && !editing.parentId && (
              <span className="muted" style={{ fontSize: "0.82rem" }}>
                Want to edit the Home Page two main category showcase cards as well?{" "}
                <Link href="/admin/customize?tab=dual" className="link">
                  Open Home Showcase Cards →
                </Link>
              </span>
            )}
          </div>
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
              ref={nameInputRef}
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
              disabled={editingChildCount > 0}
              onChange={(e) => setForm((f) => ({ ...f, parentId: e.target.value }))}
            >
              <option value="">
                {editingChildCount > 0
                  ? `Main Top-Level Category (${editingChildCount} sub-categories)`
                  : "None (Main Top-Level Category)"}
              </option>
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
            <div style={{ display: "flex", gap: "0.55rem", alignItems: "center" }}>
              {form.image && (
                <img
                  src={form.image}
                  alt="Preview"
                  style={{ width: 42, height: 42, objectFit: "cover", borderRadius: 6, border: "1px solid var(--line)", flexShrink: 0 }}
                />
              )}
              <input
                id="cat-img"
                className="input"
                placeholder="/images/metal_shelf.jpg"
                value={form.image}
                onChange={(e) => setForm((f) => ({ ...f, image: e.target.value }))}
              />
            </div>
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
            <label htmlFor="cat-file">{uploading ? "Uploading cover image…" : "Upload cover image"}</label>
            <input id="cat-file" type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadImage} disabled={uploading} />
          </div>
        </div>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        {statusMsg && <div className="alert alert-success" role="status">{statusMsg}</div>}
        <div style={{ display: "flex", gap: "0.65rem", flexWrap: "wrap", alignItems: "center" }}>
          <button type="submit" className="btn btn-brass btn-sm" disabled={busy || uploading} id="cat-submit">
            {busy ? "Saving…" : editing ? "Save category" : "Create category"}
          </button>
          {editing && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={reset}>
              Cancel
            </button>
          )}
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

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
          <button
            type="button"
            className={`btn btn-sm ${!showEmpty ? "btn-brass" : "btn-ghost"}`}
            onClick={() => setShowEmpty(false)}
          >
            With Products ({usedRows.length})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${showEmpty ? "btn-brass" : "btn-ghost"}`}
            onClick={() => setShowEmpty(true)}
          >
            Show All ({categories.length})
          </button>
        </div>
        <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
          {emptyRows.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              id="cat-clean-empty"
              disabled={busy}
              onClick={cleanEmptyCategories}
            >
              Delete {emptyRows.length} empty unused categories
            </button>
          )}
          {hasNonBaseCategories && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              id="cat-reset-all"
              disabled={busy}
              onClick={resetToAllProductsOnly}
            >
              Reset to “All Products” Only
            </button>
          )}
        </div>
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Category</th>
              <th>Type</th>
              <th>Slug</th>
              <th>Products</th>
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((c) => (
              <tr
                key={c.id}
                style={{
                  background:
                    editing?.id === c.id
                      ? "hsl(37 44% 50% / 0.14)"
                      : c.isChild
                      ? undefined
                      : "hsl(37 44% 50% / 0.05)",
                }}
              >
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
                <td>{c._count?.products || 0}</td>
                <td>
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      id={`cat-edit-${c.id}`}
                      onClick={() => startEdit(c)}
                    >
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

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatPKR } from "@/lib/store";

export default function AdminCouponsClient({ initialCoupons }) {
  const router = useRouter();
  const [form, setForm] = useState({
    code: "",
    type: "PERCENT",
    value: "10",
    minOrder: "0",
    maxUses: "",
    expiresAt: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const res = await fetch("/api/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        value: Number(form.value),
        minOrder: Number(form.minOrder || 0),
        maxUses: form.maxUses ? Number(form.maxUses) : null,
        expiresAt: form.expiresAt || null,
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) return setError(data.error || "Could not create coupon.");
    setForm({ code: "", type: "PERCENT", value: "10", minOrder: "0", maxUses: "", expiresAt: "" });
    router.refresh();
  }

  async function toggleActive(c) {
    await fetch(`/api/coupons/${c.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !c.active }),
    });
    router.refresh();
  }

  async function remove(c) {
    if (!confirm(`Delete promo code “${c.code}”?`)) return;
    await fetch(`/api/coupons/${c.id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <div style={{ display: "grid", gap: "1.5rem" }}>
      <form className="panel" onSubmit={create} style={{ display: "grid", gap: "0.9rem" }}>
        <h2 style={{ fontSize: "1.2rem", margin: 0 }}>Create promo code</h2>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="cp-code">Code *</label>
            <input
              id="cp-code"
              className="input"
              required
              placeholder="e.g. EID15"
              value={form.code}
              onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
            />
          </div>
          <div className="field">
            <label htmlFor="cp-type">Discount type *</label>
            <select
              id="cp-type"
              className="select"
              value={form.type}
              onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
            >
              <option value="PERCENT">Percentage (%)</option>
              <option value="FIXED">Flat amount (PKR)</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="cp-val">Value ({form.type === "PERCENT" ? "%" : "PKR"}) *</label>
            <input
              id="cp-val"
              type="number"
              min="1"
              className="input"
              required
              value={form.value}
              onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))}
            />
          </div>
          <div className="field">
            <label htmlFor="cp-min">Minimum order (PKR)</label>
            <input
              id="cp-min"
              type="number"
              min="0"
              className="input"
              value={form.minOrder}
              onChange={(e) => setForm((f) => ({ ...f, minOrder: e.target.value }))}
            />
          </div>
          <div className="field">
            <label htmlFor="cp-max">Max total uses (optional)</label>
            <input
              id="cp-max"
              type="number"
              min="1"
              className="input"
              placeholder="Unlimited"
              value={form.maxUses}
              onChange={(e) => setForm((f) => ({ ...f, maxUses: e.target.value }))}
            />
          </div>
          <div className="field">
            <label htmlFor="cp-exp">Expiry date (optional)</label>
            <input
              id="cp-exp"
              type="date"
              className="input"
              value={form.expiresAt}
              onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))}
            />
          </div>
        </div>
        {error && <div className="alert alert-error">{error}</div>}
        <div>
          <button type="submit" className="btn btn-brass btn-sm" disabled={busy}>
            {busy ? "Creating…" : "Create coupon"}
          </button>
        </div>
      </form>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Discount</th>
              <th>Min order</th>
              <th>Usage</th>
              <th>State</th>
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {initialCoupons.map((c) => (
              <tr key={c.id}>
                <td><strong>{c.code}</strong></td>
                <td>{c.type === "PERCENT" ? `${c.value}% off` : `${formatPKR(c.value)} off`}</td>
                <td>{c.minOrder > 0 ? formatPKR(c.minOrder) : "None"}</td>
                <td>
                  {c.usedCount}
                  {c.maxUses ? ` / ${c.maxUses}` : ""}
                </td>
                <td>
                  <span className={`badge ${c.active ? "badge-DELIVERED" : "badge-CANCELLED"}`}>
                    {c.active ? "Active" : "Paused"}
                  </span>
                </td>
                <td>
                  <div className="row-actions">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleActive(c)}>
                      {c.active ? "Pause" : "Activate"}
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

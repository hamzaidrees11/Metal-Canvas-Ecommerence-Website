"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatCouponLabel, formatPKR } from "@/lib/store";
import { fetchJson } from "@/lib/fetch-safe";

export default function AdminCouponsClient({ initialCoupons }) {
  const router = useRouter();
  const [form, setForm] = useState({
    code: "",
    type: "PERCENT",
    value: "10",
    minOrder: "0",
    maxUses: "",
    expiresAt: "",
    autoApply: false,
    firstOrderOnly: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const { ok, error: reqErr } = await fetchJson("/api/coupons", {
      method: "POST",
      body: JSON.stringify({
        ...form,
        value: form.type === "FREE_SHIPPING" ? 0 : Number(form.value),
        minOrder: Number(form.minOrder || 0),
        maxUses: form.maxUses ? Number(form.maxUses) : null,
        expiresAt: form.expiresAt || null,
        autoApply: Boolean(form.autoApply),
        firstOrderOnly: Boolean(form.firstOrderOnly),
      }),
    });
    setBusy(false);
    if (!ok) return setError(reqErr || "Could not create coupon.");
    setForm({
      code: "",
      type: "PERCENT",
      value: "10",
      minOrder: "0",
      maxUses: "",
      expiresAt: "",
      autoApply: false,
      firstOrderOnly: false,
    });
    router.refresh();
  }

  async function patchCoupon(c, patch) {
    await fetchJson(`/api/coupons/${c.id}`, {
      method: "PUT",
      body: JSON.stringify(patch),
    });
    router.refresh();
  }

  async function remove(c) {
    if (!confirm(`Delete promo code “${c.code}”?`)) return;
    await fetchJson(`/api/coupons/${c.id}`, { method: "DELETE" });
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
              placeholder="e.g. WELCOME10 or FREESHIP"
              value={form.code}
              onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
            />
          </div>
          <div className="field">
            <label htmlFor="cp-type">Offer type *</label>
            <select
              id="cp-type"
              className="select"
              value={form.type}
              onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
            >
              <option value="PERCENT">Percentage (%)</option>
              <option value="FIXED">Flat amount (PKR)</option>
              <option value="FREE_SHIPPING">Free Shipping (Rs 0 delivery)</option>
            </select>
          </div>
          {form.type !== "FREE_SHIPPING" && (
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
          )}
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
          <div className="field full" style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap", paddingTop: "0.25rem" }}>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={form.autoApply}
                onChange={(e) => setForm((f) => ({ ...f, autoApply: e.target.checked }))}
              />
              Auto-apply at checkout when order conditions match
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={form.firstOrderOnly}
                onChange={(e) => setForm((f) => ({ ...f, firstOrderOnly: e.target.checked }))}
              />
              First-time customers only (0 previous orders)
            </label>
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
              <th>Offer</th>
              <th>Conditions</th>
              <th>Usage</th>
              <th>State</th>
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {initialCoupons.map((c) => (
              <tr key={c.id}>
                <td><strong>{c.code}</strong></td>
                <td>{formatCouponLabel(c)}</td>
                <td>
                  <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap", alignItems: "center" }}>
                    <span>{c.minOrder > 0 ? `Min ${formatPKR(c.minOrder)}` : "No min"}</span>
                    {c.autoApply && <span className="badge badge-PAID">Auto-apply</span>}
                    {c.firstOrderOnly && <span className="badge badge-CONFIRMED">1st order</span>}
                  </div>
                </td>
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
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => patchCoupon(c, { autoApply: !c.autoApply })}
                    >
                      {c.autoApply ? "Disable Auto" : "Auto-apply"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => patchCoupon(c, { firstOrderOnly: !c.firstOrderOnly })}
                    >
                      {c.firstOrderOnly ? "All Buyers" : "1st Order Only"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => patchCoupon(c, { active: !c.active })}
                    >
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

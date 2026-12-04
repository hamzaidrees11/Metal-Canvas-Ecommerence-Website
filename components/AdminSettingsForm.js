"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AdminSettingsForm({ initial }) {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError("");
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) return setError(data.error || "Could not save settings.");
    setForm(data.settings);
    setSaved(true);
    router.refresh();
  }

  return (
    <form className="panel" onSubmit={submit} style={{ maxWidth: 820, display: "grid", gap: "1.25rem" }}>
      <h2 style={{ fontSize: "1.25rem", margin: 0 }}>Business &amp; Contact Information</h2>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="st-name">Store name</label>
          <input id="st-name" className="input" required value={form.storeName} onChange={set("storeName")} />
        </div>
        <div className="field">
          <label htmlFor="st-city">Workshop city</label>
          <input id="st-city" className="input" required value={form.city} onChange={set("city")} />
        </div>
        <div className="field">
          <label htmlFor="st-phone">Display phone number</label>
          <input id="st-phone" className="input" required value={form.phone} onChange={set("phone")} />
        </div>
        <div className="field">
          <label htmlFor="st-wa">WhatsApp number (digits only, e.g. 923001234567)</label>
          <input id="st-wa" className="input" required value={form.whatsapp} onChange={set("whatsapp")} />
        </div>
        <div className="field full">
          <label htmlFor="st-email">Store email (also receives new order &amp; inquiry alerts)</label>
          <input id="st-email" type="email" className="input" required value={form.email} onChange={set("email")} />
        </div>
      </div>

      <h2 style={{ fontSize: "1.25rem", margin: "0.5rem 0 0" }}>Shipping Rules (PKR)</h2>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="st-ship">Standard shipping fee (PKR)</label>
          <input id="st-ship" type="number" min="0" className="input" required value={form.shippingFee} onChange={set("shippingFee")} />
        </div>
        <div className="field">
          <label htmlFor="st-free">Free shipping threshold (PKR)</label>
          <input id="st-free" type="number" min="0" className="input" required value={form.freeShippingThreshold} onChange={set("freeShippingThreshold")} />
        </div>
      </div>

      <h2 style={{ fontSize: "1.25rem", margin: "0.5rem 0 0" }}>Payment Account Instructions (shown at Checkout)</h2>
      <div className="form-grid">
        <div className="field full">
          <label htmlFor="st-jc">JazzCash instructions</label>
          <textarea id="st-jc" className="textarea" rows={2} value={form.jazzcashNote} onChange={set("jazzcashNote")} />
        </div>
        <div className="field full">
          <label htmlFor="st-ep">Easypaisa instructions</label>
          <textarea id="st-ep" className="textarea" rows={2} value={form.easypaisaNote} onChange={set("easypaisaNote")} />
        </div>
        <div className="field full">
          <label htmlFor="st-bank">Bank Transfer / IBAN instructions</label>
          <textarea id="st-bank" className="textarea" rows={2} value={form.bankNote} onChange={set("bankNote")} />
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {saved && <div className="alert alert-success">Settings saved! Live across the storefront immediately.</div>}

      <div>
        <button type="submit" className="btn btn-brass" disabled={saving}>
          {saving ? "Saving…" : "Save store settings"}
        </button>
      </div>
    </form>
  );
}

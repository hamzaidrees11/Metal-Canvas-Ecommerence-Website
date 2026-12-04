"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PROVINCES } from "@/lib/store";

export default function AccountProfileForm({ user }) {
  const router = useRouter();
  const [form, setForm] = useState({
    name: user.name || "",
    phone: user.phone || "",
    address: user.address || "",
    city: user.city || "",
    province: user.province || "Punjab",
    postalCode: user.postalCode || "",
    currentPassword: "",
    newPassword: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError("");
    setSaved(false);
    setSaving(true);
    const res = await fetch("/api/account/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) return setError(data.error || "Could not update profile.");
    setForm((f) => ({ ...f, currentPassword: "", newPassword: "" }));
    setSaved(true);
    router.refresh();
  }

  return (
    <form className="panel" onSubmit={submit} style={{ display: "grid", gap: "0.9rem" }}>
      <h2 style={{ fontSize: "1.25rem", margin: 0 }}>Edit profile &amp; saved address</h2>
      <div className="field">
        <label htmlFor="prof-name">Full name *</label>
        <input id="prof-name" className="input" required value={form.name} onChange={set("name")} />
      </div>
      <div className="field">
        <label htmlFor="prof-phone">Mobile number</label>
        <input id="prof-phone" className="input" placeholder="03XX XXXXXXX" value={form.phone} onChange={set("phone")} />
      </div>
      <div className="field">
        <label htmlFor="prof-address">Default address</label>
        <input id="prof-address" className="input" placeholder="House #, street, area" value={form.address} onChange={set("address")} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.65rem" }}>
        <div className="field">
          <label htmlFor="prof-city">City</label>
          <input id="prof-city" className="input" value={form.city} onChange={set("city")} />
        </div>
        <div className="field">
          <label htmlFor="prof-postal">Postal code</label>
          <input id="prof-postal" className="input" value={form.postalCode} onChange={set("postalCode")} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="prof-province">Province</label>
        <select id="prof-province" className="select" value={form.province} onChange={set("province")}>
          {PROVINCES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>

      <details style={{ borderTop: "1px solid var(--line)", paddingTop: "0.75rem" }}>
        <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: "0.9rem" }}>Change password (optional)</summary>
        <div style={{ display: "grid", gap: "0.75rem", marginTop: "0.75rem" }}>
          <div className="field">
            <label htmlFor="prof-cur-pw">Current password</label>
            <input id="prof-cur-pw" type="password" className="input" value={form.currentPassword} onChange={set("currentPassword")} />
          </div>
          <div className="field">
            <label htmlFor="prof-new-pw">New password (min 6 chars)</label>
            <input id="prof-new-pw" type="password" className="input" minLength={6} value={form.newPassword} onChange={set("newPassword")} />
          </div>
        </div>
      </details>

      {error && <div className="alert alert-error">{error}</div>}
      {saved && <div className="alert alert-success">Profile saved ✓</div>}
      <button type="submit" className="btn btn-brass btn-sm" disabled={saving}>
        {saving ? "Saving…" : "Save profile"}
      </button>
    </form>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PROVINCES } from "@/lib/store";
import { getCitiesForProvince, validateCityInProvince } from "@/lib/pakistan-locations";
import {
  sanitizeNameInput,
  sanitizePhoneInput,
  validateFullName,
  validatePakPhone,
  validateStreetAddress,
} from "@/lib/auth-validation";

export default function AccountProfileForm({ user }) {
  const router = useRouter();
  const [form, setForm] = useState({
    name: user.name || "",
    phone: user.phone || "",
    province: user.province || "",
    city: user.city || "",
    address: user.address || "",
    currentPassword: "",
    newPassword: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const set = (k) => (e) => {
    let val = e.target.value;
    if (k === "name") val = sanitizeNameInput(val);
    if (k === "phone") val = sanitizePhoneInput(val);
    setForm((f) => ({ ...f, [k]: val }));
  };
  const provinceCities = form.province ? getCitiesForProvince(form.province) : [];
  const nameCheck = form.name.trim() ? validateFullName(form.name) : null;
  const phoneCheck = form.phone.trim() ? validatePakPhone(form.phone, { required: false }) : null;
  const cityCheck =
    form.province && form.city.trim().length >= 2 ? validateCityInProvince(form.city, form.province) : null;
  const addressCheck = form.address.trim()
    ? validateStreetAddress(form.address, {
        name: form.name,
        email: user.email || "",
        phone: form.phone,
        accountName: user.name || "",
        accountEmail: user.email || "",
        accountPhone: user.phone || "",
        city: form.city,
        province: form.province,
      })
    : null;

  async function submit(e) {
    e.preventDefault();
    setError("");
    setSaved(false);
    const nameRes = validateFullName(form.name);
    if (!nameRes.ok) return setError(nameRes.error);
    const phoneRes = validatePakPhone(form.phone, { required: false });
    if (!phoneRes.ok) return setError(phoneRes.error);
    if (form.city.trim() || form.province) {
      const check = validateCityInProvince(form.city, form.province);
      if (!check.ok) return setError(check.error);
    }
    if (form.address.trim() && addressCheck && !addressCheck.ok) {
      return setError(addressCheck.error);
    }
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
        <input id="prof-name" className="input" required minLength={3} maxLength={50} value={form.name} onChange={set("name")} />
        {nameCheck && !nameCheck.ok && (
          <span className="hint" role="alert" style={{ color: "var(--danger)", marginTop: "0.2rem" }}>
            {nameCheck.error}
          </span>
        )}
      </div>
      <div className="field">
        <label htmlFor="prof-phone">Mobile number</label>
        <input id="prof-phone" className="input" inputMode="tel" maxLength={16} placeholder="03XX XXXXXXX" value={form.phone} onChange={set("phone")} />
        {phoneCheck && !phoneCheck.ok && (
          <span className="hint" role="alert" style={{ color: "var(--danger)", marginTop: "0.2rem" }}>
            {phoneCheck.error}
          </span>
        )}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(140px, 100%), 1fr))", gap: "0.65rem" }}>
        <div className="field">
          <label htmlFor="prof-province">Province</label>
          <select
            id="prof-province"
            className="select"
            value={form.province}
            onChange={(e) => {
              const nextProv = e.target.value;
              setForm((f) => ({
                ...f,
                province: nextProv,
                city: f.city && !validateCityInProvince(f.city, nextProv).ok ? "" : f.city,
              }));
            }}
          >
            <option value="">Select province…</option>
            {PROVINCES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="prof-city">City</label>
          <input
            id="prof-city"
            className="input"
            disabled={!form.province}
            placeholder={form.province ? `City in ${form.province}` : "Select province first"}
            value={form.city}
            onChange={set("city")}
            list="prof-province-cities"
          />
          <datalist id="prof-province-cities">
            {provinceCities.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
      </div>
      {cityCheck && !cityCheck.ok && (
        <div className="hint" style={{ color: "var(--danger)", marginTop: "-0.4rem" }}>
          {cityCheck.error}
        </div>
      )}
      <div className="field">
        <label htmlFor="prof-address">Default address</label>
        <input id="prof-address" className="input" placeholder="House #, street, area" value={form.address} onChange={set("address")} />
        {addressCheck && !addressCheck.ok && (
          <span className="hint" role="alert" style={{ color: "var(--danger)", marginTop: "0.2rem" }}>
            {addressCheck.error}
          </span>
        )}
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

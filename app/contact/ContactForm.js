"use client";

import { useState } from "react";
import { fetchJson } from "@/lib/fetch-safe";
import {
  sanitizeNameInput,
  sanitizePhoneInput,
  validateEmail,
  validateFullName,
  validatePakPhone,
} from "@/lib/auth-validation";

export default function ContactForm() {
  const [form, setForm] = useState({ name: "", email: "", phone: "", subject: "Custom Order Quote", message: "" });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");

  const set = (k) => (e) => {
    let val = e.target.value;
    if (k === "name") val = sanitizeNameInput(val);
    if (k === "phone") val = sanitizePhoneInput(val);
    setForm((f) => ({ ...f, [k]: val }));
    if (error) setError("");
  };

  const nameCheck = form.name.trim() ? validateFullName(form.name) : null;
  const phoneCheck = form.phone.trim() ? validatePakPhone(form.phone, { required: false }) : null;
  const emailCheck = form.email.trim() ? validateEmail(form.email) : null;

  async function submit(e) {
    e.preventDefault();
    if (sending) return;
    setError("");
    setSent("");
    const nameRes = validateFullName(form.name);
    if (!nameRes.ok) return setError(nameRes.error);
    const phoneRes = validatePakPhone(form.phone, { required: false });
    if (!phoneRes.ok) return setError(phoneRes.error);
    const emailRes = validateEmail(form.email);
    if (!emailRes.ok) return setError(emailRes.error);
    setSending(true);
    const { ok, data, error: reqErr } = await fetchJson("/api/contact", {
      method: "POST",
      body: JSON.stringify({
        ...form,
        name: nameRes.value,
        phone: phoneRes.value,
        email: emailRes.value,
      }),
    });
    setSending(false);
    if (!ok) return setError(reqErr || "Could not send message.");
    setSent(data.message || "Message received!");
    setForm({ name: "", email: "", phone: "", subject: "Custom Order Quote", message: "" });
  }

  return (
    <form className="panel" onSubmit={submit} style={{ display: "grid", gap: "1rem" }}>
      <h2 style={{ fontSize: "1.4rem", margin: 0 }}>Send us a message</h2>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="ct-name">Full name *</label>
          <input
            id="ct-name"
            className="input"
            required
            minLength={3}
            maxLength={50}
            placeholder="Letters & spaces only"
            value={form.name}
            onChange={set("name")}
          />
          {nameCheck && !nameCheck.ok && (
            <span className="hint" role="alert" style={{ color: "var(--danger)", marginTop: "0.2rem" }}>
              {nameCheck.error}
            </span>
          )}
        </div>
        <div className="field">
          <label htmlFor="ct-phone">Mobile number</label>
          <input
            id="ct-phone"
            className="input"
            inputMode="tel"
            maxLength={16}
            placeholder="03XX XXXXXXX"
            value={form.phone}
            onChange={set("phone")}
          />
          {phoneCheck && !phoneCheck.ok && (
            <span className="hint" role="alert" style={{ color: "var(--danger)", marginTop: "0.2rem" }}>
              {phoneCheck.error}
            </span>
          )}
        </div>
        <div className="field full">
          <label htmlFor="ct-email">Email *</label>
          <input
            id="ct-email"
            type="email"
            className="input"
            required
            maxLength={254}
            placeholder="e.g. name@gmail.com"
            value={form.email}
            onChange={set("email")}
          />
          {emailCheck && !emailCheck.ok && (
            <span className="hint" role="alert" style={{ color: "var(--danger)", marginTop: "0.2rem" }}>
              {emailCheck.error}
            </span>
          )}
        </div>
        <div className="field full">
          <label htmlFor="ct-subject">Topic *</label>
          <select id="ct-subject" className="select" value={form.subject} onChange={set("subject")}>
            <option>Custom Order Quote</option>
            <option>Custom House Name Plate</option>
            <option>Corporate / Bulk Gifting</option>
            <option>Order Support &amp; Delivery</option>
            <option>General Inquiry</option>
          </select>
        </div>
        <div className="field full">
          <label htmlFor="ct-msg">Details (size, finish, text, or question) *</label>
          <textarea
            id="ct-msg"
            className="textarea"
            rows={5}
            required
            minLength={10}
            placeholder="Tell us the approximate size (e.g. 36 x 24 in), colour/finish, and city for delivery…"
            value={form.message}
            onChange={set("message")}
          />
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {sent && <div className="alert alert-success">{sent}</div>}

      <button type="submit" className="btn btn-brass" disabled={sending} id="contact-submit">
        {sending ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}

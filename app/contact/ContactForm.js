"use client";

import { useState } from "react";

export default function ContactForm() {
  const [form, setForm] = useState({ name: "", email: "", phone: "", subject: "Custom Order Quote", message: "" });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError("");
    setSent("");
    setSending(true);
    const res = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    setSending(false);
    if (!res.ok) return setError(data.error || "Could not send message.");
    setSent(data.message || "Message received!");
    setForm({ name: "", email: "", phone: "", subject: "Custom Order Quote", message: "" });
  }

  return (
    <form className="panel" onSubmit={submit} style={{ display: "grid", gap: "1rem" }}>
      <h2 style={{ fontSize: "1.4rem", margin: 0 }}>Send us a message</h2>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="ct-name">Full name *</label>
          <input id="ct-name" className="input" required value={form.name} onChange={set("name")} />
        </div>
        <div className="field">
          <label htmlFor="ct-phone">WhatsApp / Mobile</label>
          <input id="ct-phone" className="input" placeholder="03XX XXXXXXX" value={form.phone} onChange={set("phone")} />
        </div>
        <div className="field full">
          <label htmlFor="ct-email">Email *</label>
          <input id="ct-email" type="email" className="input" required value={form.email} onChange={set("email")} />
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

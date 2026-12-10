"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { sanitizeCustomReferenceLink } from "@/lib/store";
import {
  sanitizeNameInput,
  sanitizePhoneInput,
  validateEmail,
  validateFullName,
  validatePakPhone,
} from "@/lib/auth-validation";
import { fetchJson, makeIdempotencyKey } from "@/lib/fetch-safe";

export default function CustomDesignForm({ user, initialTitle = "" }) {
  const [form, setForm] = useState({
    title: initialTitle || "",
    description: "",
    referenceLink: "",
    name: user?.name || "",
    phone: user?.phone || "",
    email: user?.email || "",
    city: user?.city || "",
  });
  const [images, setImages] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(null);
  const idemKeyRef = useRef("");

  const set = (k) => (e) => {
    let val = e.target.value;
    if (k === "name") val = sanitizeNameInput(val);
    if (k === "phone") val = sanitizePhoneInput(val);
    setForm((f) => ({ ...f, [k]: val }));
    if (error) setError("");
  };
  const nameCheck = form.name.trim() ? validateFullName(form.name) : null;
  const phoneCheck = form.phone.trim() ? validatePakPhone(form.phone, { required: true }) : null;
  const emailCheck = form.email.trim() ? validateEmail(form.email) : null;

  async function uploadRef(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (images.length >= 3) return setError("You can attach up to 3 reference photos.");
    setUploading(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload/custom", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Upload failed.");
      } else {
        setImages((prev) => [...prev, data.url]);
      }
    } catch {
      setError("Could not upload photo. Please try again.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (submitting) return;
    setError("");

    const title = form.title.trim();
    const description = form.description.trim();
    if (title.length < 3) {
      return setError("Please enter a short title for your custom order (at least 3 characters).");
    }
    if (description.length < 10) {
      return setError("Please describe your custom order in a bit more detail (at least 10 characters).");
    }
    const linkCheck = sanitizeCustomReferenceLink(form.referenceLink);
    if (!linkCheck.ok) {
      return setError(linkCheck.error);
    }
    const nameRes = validateFullName(form.name);
    if (!nameRes.ok) {
      return setError(nameRes.error);
    }
    const phoneRes = validatePakPhone(form.phone, { required: true });
    if (!phoneRes.ok) {
      return setError(phoneRes.error);
    }
    const emailRes = validateEmail(form.email);
    if (!emailRes.ok) {
      return setError(emailRes.error);
    }

    setSubmitting(true);
    if (!idemKeyRef.current) idemKeyRef.current = makeIdempotencyKey("cr");
    const { ok, data, error: reqErr } = await fetchJson("/api/custom-requests", {
      method: "POST",
      headers: { "Idempotency-Key": idemKeyRef.current },
      body: JSON.stringify({
        title,
        itemType: title,
        description,
        referenceLink: linkCheck.url,
        referenceImgs: images,
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        city: form.city.trim(),
      }),
    });
    setSubmitting(false);
    if (!ok) return setError(reqErr || "Could not submit your custom order request.");
    idemKeyRef.current = "";
    setCreated({ requestNo: data.requestNo, ...form, title });
  }

  if (created) {
    return (
      <div className="panel" style={{ maxWidth: 680, margin: "0 auto 3rem", textAlign: "center", display: "grid", gap: "1rem", padding: "2.25rem" }}>
        <span className="eyebrow">Request {created.requestNo} received</span>
        <h2 style={{ margin: 0, fontSize: "2rem" }}>Shukriya, {created.name.split(" ")[0]}!</h2>
        <p className="lead" style={{ margin: 0 }}>
          Our workshop has received your custom order request for <strong>{created.title}</strong>. We&apos;ll upload your digital proof &amp; PKR quote on the website and email you (<strong>{created.email}</strong>) within 24 hours. To start crafting, a <strong>mandatory 60% advance</strong> is paid online, and the remaining <strong>40% balance</strong> is paid once your product is ready before dispatch.
        </p>
        <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap", marginTop: "0.5rem" }}>
          <Link href={`/track?orderNo=${encodeURIComponent(created.requestNo)}`} className="btn btn-brass">
            Track &amp; Manage Request Online →
          </Link>
          {user && (
            <Link href="/account" className="btn btn-ghost">
              View in My Account
            </Link>
          )}
          <Link href="/shop" className="btn btn-ghost">
            Browse ready-made designs
          </Link>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setCreated(null);
              setImages([]);
              setForm((f) => ({ ...f, title: "", description: "", referenceLink: "" }));
            }}
          >
            Submit another design
          </button>
        </div>
      </div>
    );
  }

  return (
    <form className="contact-grid" onSubmit={submit}>
      <div style={{ display: "grid", gap: "1.25rem" }}>
        <section className="panel" style={{ display: "grid", gap: "1rem" }}>
          <h2 style={{ fontSize: "1.3rem", margin: 0 }}>1. Tell us what you want made</h2>

          <div className="field">
            <label htmlFor="cd-title">Title / Product Name *</label>
            <input
              id="cd-title"
              className="input"
              required
              minLength={3}
              maxLength={120}
              placeholder="e.g. Custom 3-Tier Corner Shelf, Wood & Metal Serving Tray, Wall Art"
              value={form.title}
              onChange={set("title")}
            />
          </div>

          <div className="field">
            <label htmlFor="cd-desc">Description &amp; Details *</label>
            <textarea
              id="cd-desc"
              className="textarea"
              rows={5}
              required
              minLength={10}
              maxLength={2500}
              placeholder="Write all details here — size/dimensions, colour or finish, material (metal/wood), quantity, or any special instructions…"
              value={form.description}
              onChange={set("description")}
            />
          </div>

          <div className="field">
            <label htmlFor="cd-upload">Reference Photo / Model / Sketch (optional, up to 3)</label>
            <input
              id="cd-upload"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={uploadRef}
              disabled={uploading || images.length >= 3}
            />
            <span className="hint">Upload a photo, screenshot, or hand sketch (JPG, PNG, WebP — max 5 MB each).</span>
            {uploading && <span className="hint">Uploading photo…</span>}
            {images.length > 0 && (
              <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginTop: "0.4rem" }}>
                {images.map((url) => (
                  <div key={url} className="custom-preview" style={{ padding: "0.35rem 0.6rem" }}>
                    <img src={url} alt="Reference upload" />
                    <button
                      type="button"
                      className="text-btn"
                      onClick={() => setImages((prev) => prev.filter((u) => u !== url))}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="field">
            <label htmlFor="cd-ref-link">Reference Link / Model URL (optional)</label>
            <input
              id="cd-ref-link"
              type="text"
              className="input"
              maxLength={500}
              placeholder="e.g. https://pinterest.com/pin/… or Instagram / Google Drive link"
              value={form.referenceLink}
              onChange={set("referenceLink")}
            />
          </div>
        </section>

        <section className="panel" style={{ display: "grid", gap: "1rem" }}>
          <h2 style={{ fontSize: "1.3rem", margin: 0 }}>2. Your Contact Details</h2>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="cd-name">Full name *</label>
              <input
                id="cd-name"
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
              <label htmlFor="cd-phone">Mobile number *</label>
              <input
                id="cd-phone"
                className="input"
                required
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
            <div className="field">
              <label htmlFor="cd-email">Email (for quote &amp; proof updates) *</label>
              <input
                id="cd-email"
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
            <div className="field">
              <label htmlFor="cd-city">City *</label>
              <input id="cd-city" className="input" required placeholder="e.g. Lahore, Karachi, Islamabad" value={form.city} onChange={set("city")} />
            </div>
          </div>

          {error && <div className="alert alert-error">{error}</div>}

          <button type="submit" className="btn btn-brass" disabled={submitting || uploading} id="cd-submit">
            {submitting ? "Sending your request…" : "Submit Custom Order Request"}
          </button>
        </section>
      </div>

      <aside style={{ display: "grid", gap: "1.25rem", alignContent: "start" }}>
        <div className="panel" style={{ display: "grid", gap: "0.85rem" }}>
          <img
            src="/images/custom_craft.jpg"
            alt="Custom metalwork on our Lahore studio workbench"
            loading="lazy"
            decoding="async"
            style={{ width: "100%", borderRadius: "var(--radius-sm)", aspectRatio: "4 / 3", objectFit: "cover" }}
          />
          <h3 style={{ margin: 0, fontSize: "1.15rem" }}>How Custom Orders Work (60% / 40%)</h3>
          <ol style={{ margin: 0, paddingLeft: "1.2rem", display: "grid", gap: "0.5rem", color: "var(--ink-2)", fontSize: "0.92rem" }}>
            <li><strong>Share your design:</strong> Enter a title, write your details, and add a reference photo or link.</li>
            <li><strong>Online proof &amp; quote:</strong> Within 24 hours we send your digital mockup &amp; PKR quote on the website and by email.</li>
            <li><strong>60% mandatory advance:</strong> Approve your proof and pay <strong>60% advance online</strong> (Card or Bank Transfer) to start workshop crafting.</li>
            <li><strong>40% when ready &amp; dispatch:</strong> Once crafted, review your finished product photo and pay the remaining <strong>40% balance online</strong> for tracked nationwide delivery.</li>
          </ol>
          <div className="demo-box" style={{ padding: "0.7rem 0.85rem", fontSize: "0.84rem" }}>
            <strong>Custom Payment Policy:</strong> Custom orders start processing only after the <strong>60% advance</strong> is confirmed. The final <strong>40%</strong> is paid when your product is ready prior to dispatch.
          </div>
        </div>

        <div className="panel" style={{ display: "grid", gap: "0.6rem" }}>
          <h3 style={{ margin: 0, fontSize: "1.08rem" }}>Already submitted a request?</h3>
          <p className="muted" style={{ margin: 0, fontSize: "0.88rem" }}>
            Track status, inspect your digital proof, message our craftsmen, or approve &amp; pay directly online.
          </p>
          <Link href="/track" className="btn btn-ghost btn-block">
            Track &amp; Approve Custom Request →
          </Link>
        </div>
      </aside>
    </form>
  );
}

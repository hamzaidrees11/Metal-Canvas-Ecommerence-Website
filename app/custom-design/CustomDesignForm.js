"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PROVINCES, sanitizeCustomReferenceLink } from "@/lib/store";
import {
  sanitizeNameInput,
  sanitizePhoneInput,
  validateCustomDescription,
  validateCustomTitle,
  validateEmail,
  validateFullName,
  validatePakPhone,
} from "@/lib/auth-validation";
import { getCitiesForProvince, validateCityInProvince } from "@/lib/pakistan-locations";
import { fetchJson, makeIdempotencyKey } from "@/lib/fetch-safe";

export default function CustomDesignForm({ user, initialTitle = "" }) {
  const router = useRouter();
  const [form, setForm] = useState({
    title: initialTitle || "",
    description: "",
    referenceLink: "",
    name: user?.name || "",
    phone: user?.phone || "",
    email: user?.email || "",
    province: user?.province || "",
    city: user?.city || "",
  });
  const [images, setImages] = useState([]);
  const [policyAgreed, setPolicyAgreed] = useState(false);
  const [touched, setTouched] = useState({});
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(null);
  const [copiedNo, setCopiedNo] = useState(false);
  const idemKeyRef = useRef("");

  useEffect(() => {
    function handlePrefillTitle(e) {
      const nextTitle = String(e?.detail?.title || "").trim();
      if (!nextTitle) return;
      setCreated(null);
      setForm((prev) => ({ ...prev, title: `Similar to: ${nextTitle}`.slice(0, 120) }));
      const el = document.getElementById("cd-title");
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.focus({ preventScroll: true });
      }
    }
    window.addEventListener("mc:prefill-custom-title", handlePrefillTitle);
    return () => window.removeEventListener("mc:prefill-custom-title", handlePrefillTitle);
  }, []);

  const set = (k) => (e) => {
    let val = e.target.value;
    if (k === "name") val = sanitizeNameInput(val);
    if (k === "phone") val = sanitizePhoneInput(val);
    setForm((f) => ({ ...f, [k]: val }));
    if (error) setError("");
  };
  const markTouched = (k) => () => setTouched((t) => ({ ...t, [k]: true }));

  const titleCheck =
    touched.title || form.title.trim()
      ? validateCustomTitle(form.title, { name: form.name, email: form.email, phone: form.phone })
      : null;
  const descCheck =
    touched.description || form.description.trim()
      ? validateCustomDescription(form.description, { name: form.name, email: form.email, phone: form.phone })
      : null;
  const refLinkCheck = form.referenceLink.trim() ? sanitizeCustomReferenceLink(form.referenceLink) : null;
  const photoError =
    touched.images && images.length === 0
      ? "Please upload at least 1 reference photo, sketch, or model image so our workshop can craft the exact design."
      : "";
  const nameCheck = touched.name || form.name.trim() ? validateFullName(form.name) : null;
  const phoneCheck = touched.phone || form.phone.trim() ? validatePakPhone(form.phone, { required: true }) : null;
  const emailCheck = touched.email || form.email.trim() ? validateEmail(form.email) : null;
  const provinceCities = form.province ? getCitiesForProvince(form.province) : [];
  const cityCheck =
    form.province && (touched.city || form.city.trim().length >= 2)
      ? validateCityInProvince(form.city, form.province)
      : null;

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
        setTouched((t) => ({ ...t, images: true }));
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
    if (submitting || uploading) return;
    setError("");
    setTouched({
      title: true,
      description: true,
      images: true,
      referenceLink: true,
      name: true,
      phone: true,
      email: true,
      province: true,
      city: true,
      policy: true,
    });

    const titleRes = validateCustomTitle(form.title, { name: form.name, email: form.email, phone: form.phone });
    if (!titleRes.ok) return setError(titleRes.error);

    const descRes = validateCustomDescription(form.description, {
      name: form.name,
      email: form.email,
      phone: form.phone,
    });
    if (!descRes.ok) return setError(descRes.error);

    if (images.length === 0) {
      return setError("Please upload at least 1 reference photo, sketch, or model image so our workshop can craft the exact design.");
    }

    const linkRes = sanitizeCustomReferenceLink(form.referenceLink);
    if (!linkRes.ok) return setError(linkRes.error);

    const nameRes = validateFullName(form.name);
    if (!nameRes.ok) return setError(nameRes.error);

    const phoneRes = validatePakPhone(form.phone, { required: true });
    if (!phoneRes.ok) return setError(phoneRes.error);

    const emailRes = validateEmail(form.email);
    if (!emailRes.ok) return setError(emailRes.error);

    if (!PROVINCES.includes(form.province)) {
      return setError("Please select your province first.");
    }
    const locRes = validateCityInProvince(form.city, form.province);
    if (!locRes.ok) return setError(locRes.error);

    if (!policyAgreed) {
      return setError("Please confirm the 60% advance / 40% balance custom order policy before submitting.");
    }

    setSubmitting(true);
    if (!idemKeyRef.current) idemKeyRef.current = makeIdempotencyKey("cr");
    const { ok, status, data, error: reqErr } = await fetchJson("/api/custom-requests", {
      method: "POST",
      headers: { "Idempotency-Key": idemKeyRef.current },
      body: JSON.stringify({
        title: titleRes.value,
        itemType: titleRes.value,
        description: descRes.value,
        referenceLink: linkRes.url,
        referenceImgs: images,
        name: nameRes.value,
        phone: phoneRes.value,
        email: emailRes.value,
        province: form.province,
        city: locRes.city,
        policyAgreed: true,
      }),
    });
    setSubmitting(false);
    if (!ok) {
      if (status === 401) {
        router.push("/login?next=/custom-design&reason=custom-design");
        return;
      }
      return setError(reqErr || "Could not submit your custom order request.");
    }
    idemKeyRef.current = "";
    setCreated({ requestNo: data.requestNo, ...form, name: nameRes.value, email: emailRes.value, title: titleRes.value });
  }

  if (created) {
    async function copyTrackingNo() {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(created.requestNo);
        } else {
          const ta = document.createElement("textarea");
          ta.value = created.requestNo;
          ta.setAttribute("readonly", "");
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          document.body.removeChild(ta);
        }
        setCopiedNo(true);
        setTimeout(() => setCopiedNo(false), 2200);
      } catch {}
    }

    return (
      <div className="panel" style={{ maxWidth: 680, margin: "0 auto 3rem", textAlign: "center", display: "grid", gap: "1rem", padding: "2.25rem" }}>
        <span className="eyebrow">Custom Order Submitted · Step 1 of 6</span>
        <h2 style={{ margin: 0, fontSize: "2rem" }}>Shukriya, {created.name.split(" ")[0]}!</h2>
        <div className="custom-confirm-code-box">
          <span className="muted" style={{ fontSize: "0.78rem", textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700 }}>
            Your Custom Tracking Number
          </span>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.65rem", flexWrap: "wrap" }}>
            <code className="custom-confirm-code">{created.requestNo}</code>
            <button type="button" className="btn btn-ghost btn-sm" onClick={copyTrackingNo}>
              {copiedNo ? "Copied ✓" : "Copy Request #"}
            </button>
          </div>
          <span className="muted" style={{ fontSize: "0.8rem" }}>
            Use this Request # with <strong>{created.email}</strong> or your mobile number anytime on Track Order.
          </span>
        </div>
        <p className="lead" style={{ margin: 0 }}>
          Our workshop has received your custom order request for <strong>{created.title}</strong>. We&apos;ll send your itemized <strong>Metal Canvas Original Receipt</strong> to <strong>{created.email}</strong> within 24 hours. To start crafting, a <strong>mandatory 60% advance</strong> is paid online, and the remaining <strong>40% balance</strong> is paid once your product is ready.
        </p>
        <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap", marginTop: "0.5rem" }}>
          <Link href={`/track?orderNo=${encodeURIComponent(created.requestNo)}`} className="btn btn-brass">
            Track Live Stage Online →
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
              setPolicyAgreed(false);
              setTouched({});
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
    <form className="contact-grid" onSubmit={submit} noValidate>
      <div style={{ display: "grid", gap: "1.25rem", minWidth: 0 }}>
        <section className="panel" style={{ display: "grid", gap: "1rem" }}>
          <div>
            <h2 style={{ fontSize: "1.3rem", margin: 0 }}>1. Design Details &amp; Reference Photo *</h2>
            <p className="muted" style={{ fontSize: "0.84rem", margin: "0.25rem 0 0" }}>
              All fields marked with * are mandatory so our workshop receives accurate specs and crafts the exact piece.
            </p>
          </div>

          <div className="field">
            <label htmlFor="cd-title">Title / Product Name *</label>
            <input
              id="cd-title"
              className="input"
              required
              minLength={4}
              maxLength={120}
              placeholder="e.g. Custom 3-Tier Corner Shelf, Wood & Metal Serving Tray, Wall Art"
              value={form.title}
              onChange={set("title")}
              onBlur={markTouched("title")}
              aria-invalid={Boolean(titleCheck && !titleCheck.ok)}
            />
            {titleCheck && !titleCheck.ok && (
              <span className="hint" id="cd-title-error" role="alert" style={{ color: "var(--danger)", marginTop: "0.2rem" }}>
                {titleCheck.error}
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor="cd-desc">Description &amp; Workshop Details *</label>
            <textarea
              id="cd-desc"
              className="textarea"
              rows={5}
              required
              minLength={20}
              maxLength={2500}
              placeholder="Write complete workshop details — exact dimensions (width × height × depth), colour/finish, material (mild steel / stainless / wood), quantity, and placement…"
              value={form.description}
              onChange={set("description")}
              onBlur={markTouched("description")}
              aria-invalid={Boolean(descCheck && !descCheck.ok)}
            />
            {descCheck && !descCheck.ok ? (
              <span className="hint" id="cd-desc-error" role="alert" style={{ color: "var(--danger)", marginTop: "0.2rem" }}>
                {descCheck.error}
              </span>
            ) : (
              <span className="hint">
                Include dimensions, finish/colour, material, and quantity (minimum 20 characters · {form.description.trim().length}/2500).
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor="cd-upload">Reference Photo / Model / Sketch * (Required — 1 to 3 photos)</label>
            <input
              id="cd-upload"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={uploadRef}
              disabled={uploading || images.length >= 3}
              aria-invalid={Boolean(photoError)}
            />
            <span className="hint">
              Mandatory: upload at least 1 clear photo, screenshot, or hand sketch (JPG, PNG, WebP — max 5 MB each) so our craftsmen build the exact design.
            </span>
            {uploading && <span className="hint">Uploading photo…</span>}
            {images.length > 0 && (
              <>
                <span className="hint" style={{ color: "var(--success)", fontWeight: 600 }}>
                  ✓ {images.length} reference photo{images.length > 1 ? "s" : ""} attached for workshop
                </span>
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
              </>
            )}
            {photoError && (
              <span className="hint" id="cd-upload-error" role="alert" style={{ color: "var(--danger)", marginTop: "0.2rem" }}>
                {photoError}
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor="cd-ref-link">Reference Link / Model URL (optional — Pinterest, Instagram, or Drive)</label>
            <input
              id="cd-ref-link"
              type="url"
              className="input"
              maxLength={500}
              placeholder="e.g. https://pinterest.com/pin/… or Google Drive link"
              value={form.referenceLink}
              onChange={set("referenceLink")}
              onBlur={markTouched("referenceLink")}
              aria-invalid={Boolean(refLinkCheck && !refLinkCheck.ok)}
            />
            {refLinkCheck && !refLinkCheck.ok && (
              <span className="hint" id="cd-ref-link-error" role="alert" style={{ color: "var(--danger)", marginTop: "0.2rem" }}>
                {refLinkCheck.error}
              </span>
            )}
          </div>
        </section>

        <section className="panel" style={{ display: "grid", gap: "1rem" }}>
          <h2 style={{ fontSize: "1.3rem", margin: 0 }}>2. Your Contact &amp; Delivery Location *</h2>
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
                onBlur={markTouched("name")}
                autoComplete="name"
                aria-invalid={Boolean(nameCheck && !nameCheck.ok)}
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
                onBlur={markTouched("phone")}
                autoComplete="tel"
                aria-invalid={Boolean(phoneCheck && !phoneCheck.ok)}
              />
              {phoneCheck && !phoneCheck.ok && (
                <span className="hint" role="alert" style={{ color: "var(--danger)", marginTop: "0.2rem" }}>
                  {phoneCheck.error}
                </span>
              )}
            </div>
            <div className="field full">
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
                onBlur={markTouched("email")}
                autoComplete="email"
                aria-invalid={Boolean(emailCheck && !emailCheck.ok)}
              />
              {emailCheck && !emailCheck.ok && (
                <span className="hint" role="alert" style={{ color: "var(--danger)", marginTop: "0.2rem" }}>
                  {emailCheck.error}
                </span>
              )}
            </div>
            <div className="field">
              <label htmlFor="cd-province">Province *</label>
              <select
                id="cd-province"
                className="select"
                required
                value={form.province}
                onChange={(e) => {
                  const nextProv = e.target.value;
                  setForm((f) => ({
                    ...f,
                    province: nextProv,
                    city: f.city && !validateCityInProvince(f.city, nextProv).ok ? "" : f.city,
                  }));
                  setTouched((t) => ({ ...t, province: true }));
                  if (error) setError("");
                }}
              >
                <option value="">Select province first…</option>
                {PROVINCES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              {touched.province && !PROVINCES.includes(form.province) && (
                <span className="hint" role="alert" style={{ color: "var(--danger)", marginTop: "0.2rem" }}>
                  Please select your province first.
                </span>
              )}
            </div>
            <div className="field">
              <label htmlFor="cd-city">City *</label>
              <input
                id="cd-city"
                className="input"
                required
                minLength={2}
                disabled={!form.province}
                placeholder={form.province ? `Select or type city in ${form.province}` : "Select province first"}
                value={form.city}
                onChange={set("city")}
                onBlur={markTouched("city")}
                list="cd-province-cities"
                autoComplete="address-level2"
                aria-invalid={Boolean(cityCheck && !cityCheck.ok)}
              />
              <datalist id="cd-province-cities">
                {provinceCities.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
              {cityCheck?.ok && (
                <span className="hint" style={{ color: "var(--success)", marginTop: "0.2rem" }}>
                  ✓ Verified in {form.province}
                </span>
              )}
              {cityCheck && !cityCheck.ok && (
                <div className="hint" role="alert" style={{ color: "var(--danger)", marginTop: "0.2rem", display: "grid", gap: "0.25rem" }}>
                  <span>{cityCheck.error}</span>
                  {cityCheck.mismatch && cityCheck.expectedProvince && (
                    <button
                      type="button"
                      className="text-btn"
                      style={{ justifySelf: "start", fontSize: "0.8rem" }}
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          province: cityCheck.expectedProvince,
                          city: cityCheck.suggestedCity || f.city,
                        }))
                      }
                    >
                      Switch province to {cityCheck.expectedProvince} →
                    </button>
                  )}
                  {!cityCheck.mismatch && cityCheck.suggestedCity && (
                    <button
                      type="button"
                      className="text-btn"
                      style={{ justifySelf: "start", fontSize: "0.8rem" }}
                      onClick={() => setForm((f) => ({ ...f, city: cityCheck.suggestedCity }))}
                    >
                      Use “{cityCheck.suggestedCity}” →
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <label className="checkbox" style={{ alignItems: "flex-start" }}>
            <input
              id="cd-policy-agree"
              type="checkbox"
              checked={policyAgreed}
              onChange={(e) => {
                setPolicyAgreed(e.target.checked);
                if (error) setError("");
              }}
              style={{ marginTop: "0.2rem" }}
            />
            <span style={{ fontSize: "0.88rem" }}>
              I confirm my design specs are accurate and understand that custom orders require a{" "}
              <strong>60% advance</strong> to start crafting and <strong>40% balance</strong> when ready before dispatch. *
            </span>
          </label>
          {touched.policy && !policyAgreed && (
            <span className="hint" role="alert" style={{ color: "var(--danger)", marginTop: "-0.5rem" }}>
              Please check this box to confirm the 60% / 40% custom order policy.
            </span>
          )}

          {error && <div className="alert alert-error" role="alert">{error}</div>}

          <button type="submit" className="btn btn-brass" disabled={submitting || uploading} id="cd-submit">
            {submitting ? "Sending your request…" : "Submit Custom Order Request"}
          </button>
        </section>
      </div>

      <aside style={{ display: "grid", gap: "1.25rem", alignContent: "start", minWidth: 0 }}>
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
            <li><strong>Share your design:</strong> Enter a clear title, workshop details, and upload at least 1 reference photo/sketch.</li>
            <li><strong>Online proof &amp; quote:</strong> Within 24 hours we send your digital mockup &amp; PKR quote on the website and by email.</li>
            <li><strong>60% mandatory advance:</strong> Approve your proof and pay <strong>60% advance online</strong> (Bank Transfer / Card when enabled) to start workshop crafting.</li>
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

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { sanitizePhoneInput } from "@/lib/auth-validation";

export default function AdminSettingsForm({ initial, smtpStatus, paymentGateway, cloudinaryStatus, seoStatus }) {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  // Live SMTP Verification & Test Email state
  const [testTo, setTestTo] = useState(initial.email || "");
  const [smtpBusy, setSmtpBusy] = useState(false);
  const [smtpResult, setSmtpResult] = useState(null);

  // Live Cloudinary Verification state
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudResult, setCloudResult] = useState(null);

  // Instant IndexNow (Bing / DuckDuckGo / Yahoo / Yandex) submit state
  const [indexBusy, setIndexBusy] = useState(false);
  const [indexResult, setIndexResult] = useState(null);
  const [cardToggleBusy, setCardToggleBusy] = useState(false);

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

  async function verifySmtp() {
    setSmtpBusy(true);
    setSmtpResult(null);
    try {
      const res = await fetch("/api/admin/test-email?verify=1");
      const data = await res.json();
      setSmtpResult({
        ok: Boolean(data.ok),
        message: data.ok ? data.message : data.error || "SMTP verification failed.",
        hint: data.hint || "",
      });
    } catch {
      setSmtpResult({ ok: false, message: "Network error while checking SMTP." });
    } finally {
      setSmtpBusy(false);
    }
  }

  async function sendLiveTestEmail(e) {
    e.preventDefault();
    setSmtpBusy(true);
    setSmtpResult(null);
    try {
      const res = await fetch("/api/admin/test-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: testTo }),
      });
      const data = await res.json();
      setSmtpResult({
        ok: Boolean(data.sent),
        message: data.sent
          ? `Live test email sent to ${data.to} ✓ (Message ID: ${data.messageId || "ok"}). Check your inbox/spam folder!`
          : data.error || "Could not send test email.",
        hint: data.hint || "",
      });
    } catch {
      setSmtpResult({ ok: false, message: "Network error while sending test email." });
    } finally {
      setSmtpBusy(false);
    }
  }

  async function verifyCloudinary() {
    setCloudBusy(true);
    setCloudResult(null);
    try {
      const res = await fetch("/api/admin/test-cloudinary?verify=1");
      const data = await res.json();
      setCloudResult({
        ok: Boolean(data.ok),
        message: data.ok ? data.message : data.error || "Cloudinary connection failed.",
        hint: data.hint || "",
      });
    } catch {
      setCloudResult({ ok: false, message: "Network error while checking Cloudinary." });
    } finally {
      setCloudBusy(false);
    }
  }

  async function submitIndexNow() {
    setIndexBusy(true);
    setIndexResult(null);
    try {
      const res = await fetch("/api/admin/indexnow", { method: "POST" });
      const data = await res.json();
      setIndexResult({
        ok: Boolean(data.ok),
        message: data.ok
          ? data.message
          : data.error || "Could not submit URLs to IndexNow.",
      });
    } catch {
      setIndexResult({ ok: false, message: "Network error while contacting IndexNow." });
    } finally {
      setIndexBusy(false);
    }
  }

  async function toggleCardPayments() {
    if (cardToggleBusy) return;
    const nextVal = !Boolean(form.cardPaymentEnabled);
    setCardToggleBusy(true);
    setError("");
    setSaved(false);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardPaymentEnabled: nextVal }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not update Card payment setting.");
      } else {
        setForm((f) => ({ ...f, cardPaymentEnabled: Boolean(data.settings?.cardPaymentEnabled) }));
        setSaved(true);
        router.refresh();
      }
    } catch {
      setError("Network error while updating Card payment setting.");
    } finally {
      setCardToggleBusy(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: "1.5rem", maxWidth: 860 }}>
      <form className="panel" onSubmit={submit} style={{ display: "grid", gap: "1.25rem" }}>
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
            <label htmlFor="st-phone">Support phone number</label>
            <input
              id="st-phone"
              className="input"
              inputMode="tel"
              maxLength={20}
              required
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: sanitizePhoneInput(e.target.value, 20) }))}
            />
          </div>
          <div className="field">
            <label htmlFor="st-email">Store email (receives order, custom &amp; inquiry alerts)</label>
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

        <h2 style={{ fontSize: "1.25rem", margin: "0.5rem 0 0" }}>Payment Options (Card, Cash on Delivery &amp; Bank Transfer)</h2>
        <div
          className="demo-box"
          id="st-card-toggle-card"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "0.85rem",
            flexWrap: "wrap",
            borderColor: form.cardPaymentEnabled ? "var(--brass)" : undefined,
          }}
        >
          <div style={{ display: "grid", gap: "0.25rem", flex: "1 1 280px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
              <strong>Credit / Debit Card Checkout Option:</strong>
              <span className={`badge ${form.cardPaymentEnabled ? "badge-PAID" : "badge-PENDING"}`}>
                {form.cardPaymentEnabled ? "ENABLED (VISIBLE)" : "DISABLED (HIDDEN)"}
              </span>
            </div>
            <span className="muted" style={{ fontSize: "0.84rem" }}>
              Keep this OFF until your Safepay or Stripe card gateway is fully configured. While OFF, Credit / Debit Card is completely hidden from Checkout, Custom Quotes, Product pages, and Footer.
            </span>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${form.cardPaymentEnabled ? "btn-ghost" : "btn-brass"}`}
            id="st-toggle-card-btn"
            disabled={cardToggleBusy}
            onClick={toggleCardPayments}
          >
            {cardToggleBusy
              ? "Updating…"
              : form.cardPaymentEnabled
              ? "Disable Card Option"
              : "Enable Card Option"}
          </button>
        </div>
        {paymentGateway && (
          <div className="demo-box" style={{ fontSize: "0.88rem", display: "grid", gap: "0.35rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
              <strong>Live Card Payment Gateway:</strong>
              <span className={`badge ${paymentGateway.live ? "badge-PAID" : "badge-PENDING"}`}>
                {paymentGateway.live ? `${paymentGateway.provider.toUpperCase()} CONNECTED` : "NOT CONNECTED YET"}
              </span>
            </div>
            <span>{paymentGateway.label}</span>
            {!paymentGateway.live && (
              <span className="muted" style={{ fontSize: "0.82rem" }}>
                For real automatic card deductions into your Pakistani bank IBAN, create a merchant account at{" "}
                <strong>Safepay (getsafepay.com)</strong> and add <code>SAFEPAY_API_KEY</code> +{" "}
                <code>SAFEPAY_SECRET_KEY</code> in Heroku Config Vars (or <code>STRIPE_SECRET_KEY</code> for Stripe).
                Until connected, fake/unverified card charges are strictly blocked.
              </span>
            )}
          </div>
        )}
        <div className="form-grid">
          <div className="field full">
            <label htmlFor="st-bank">Store Owner Bank Account / IBAN Instructions (shown at Checkout &amp; Custom Quotes)</label>
            <textarea id="st-bank" className="textarea" rows={3} value={form.bankNote} onChange={set("bankNote")} />
            <span className="hint">
              Enter your real Bank Name, Account Title, Account Number, and IBAN — customers transfer directly into this account and upload their payment receipt screenshot for your verification.
            </span>
          </div>
        </div>

        <h2 style={{ fontSize: "1.25rem", margin: "0.5rem 0 0" }}>Search Engine Ownership Verification (Bing &amp; Google)</h2>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="st-bing-verify">Bing Webmaster Verification Code (<code>msvalidate.01</code>)</label>
            <input
              id="st-bing-verify"
              className="input"
              placeholder="Paste the content code from Bing Webmaster Tools"
              value={form.bingVerification || ""}
              onChange={set("bingVerification")}
            />
            <span className="hint">
              Verifies <code>www.metalcanvas.me</code> on Bing, Edge, DuckDuckGo &amp; Yahoo (enables both meta tag and <code>/BingSiteAuth.xml</code>).
            </span>
          </div>
          <div className="field">
            <label htmlFor="st-google-verify">Google Search Console Code (optional override)</label>
            <input
              id="st-google-verify"
              className="input"
              placeholder="Already active by default — paste only to replace"
              value={form.googleVerification || ""}
              onChange={set("googleVerification")}
            />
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

      {/* Live SMTP Email Diagnostics & Test Tool */}
      <section className="panel" id="email-diagnostics" style={{ display: "grid", gap: "1rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
          <div>
            <span className="eyebrow">Automated Email Engine</span>
            <h2 style={{ fontSize: "1.25rem", margin: "0.2rem 0 0" }}>Live SMTP Diagnostics &amp; Email Tester</h2>
          </div>
          <span className={`badge ${smtpStatus?.configured ? "badge-PAID" : "badge-PENDING"}`}>
            {smtpStatus?.configured ? "SMTP CONFIGURED" : "SMTP MISSING VARS"}
          </span>
        </div>

        <dl className="order-meta" style={{ fontSize: "0.88rem" }}>
          <div>
            <dt>SMTP Host &amp; Port</dt>
            <dd>{smtpStatus?.host ? `${smtpStatus.host}:${smtpStatus.port} (${smtpStatus.secure ? "SSL/TLS" : "STARTTLS"})` : "Not set"}</dd>
          </div>
          <div>
            <dt>SMTP User</dt>
            <dd>{smtpStatus?.userMasked || "Not set"}</dd>
          </div>
          <div>
            <dt>Sender (SMTP_FROM)</dt>
            <dd>{smtpStatus?.from || "Default"}</dd>
          </div>
          <div>
            <dt>Email Link Base URL</dt>
            <dd>{smtpStatus?.siteUrl || "—"}</dd>
          </div>
        </dl>

        {!smtpStatus?.configured && smtpStatus?.missingVars?.length > 0 && (
          <div className="alert alert-error" style={{ fontSize: "0.88rem" }}>
            Missing Heroku Config Vars: <strong>{smtpStatus.missingVars.join(", ")}</strong>. Add them in Heroku Dashboard → Settings → Reveal Config Vars.
          </div>
        )}

        <form onSubmit={sendLiveTestEmail} style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center" }}>
          <input
            type="email"
            className="input"
            required
            placeholder="Recipient email for live test…"
            value={testTo}
            onChange={(e) => setTestTo(e.target.value)}
            style={{ flex: "1 1 180px", minWidth: 0 }}
          />
          <button type="button" className="btn btn-ghost btn-sm" disabled={smtpBusy} onClick={verifySmtp}>
            {smtpBusy ? "Checking…" : "Verify SMTP Handshake"}
          </button>
          <button type="submit" className="btn btn-brass btn-sm" disabled={smtpBusy} id="send-test-email-btn">
            {smtpBusy ? "Sending…" : "Send Live Test Email"}
          </button>
        </form>

        {smtpResult && (
          <div className={`alert ${smtpResult.ok ? "alert-success" : "alert-error"}`} style={{ fontSize: "0.88rem" }}>
            <strong>{smtpResult.ok ? "Success:" : "SMTP Issue:"}</strong> {smtpResult.message}
            {smtpResult.hint && <div style={{ marginTop: "0.35rem" }}><strong>Fix hint:</strong> {smtpResult.hint}</div>}
          </div>
        )}
      </section>

      {/* Live Cloudinary Image Storage Diagnostics */}
      <section className="panel" id="cloudinary-diagnostics" style={{ display: "grid", gap: "1rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
          <div>
            <span className="eyebrow">Permanent Cloud Image Storage</span>
            <h2 style={{ fontSize: "1.25rem", margin: "0.2rem 0 0" }}>Cloudinary Diagnostics</h2>
          </div>
          <span className={`badge ${cloudinaryStatus?.configured && !cloudinaryStatus?.hasPlaceholders ? "badge-PAID" : "badge-PENDING"}`}>
            {cloudinaryStatus?.configured && !cloudinaryStatus?.hasPlaceholders ? "CLOUDINARY CONFIGURED" : "NEEDS FIX"}
          </span>
        </div>

        <dl className="order-meta" style={{ fontSize: "0.88rem" }}>
          <div>
            <dt>Cloud Name</dt>
            <dd>{cloudinaryStatus?.cloudName || "Not set"}</dd>
          </div>
          <div>
            <dt>API Key</dt>
            <dd>{cloudinaryStatus?.apiKeyMasked || "Not set"}</dd>
          </div>
          <div>
            <dt>Config Source</dt>
            <dd>{cloudinaryStatus?.source || "Not configured (using ephemeral local disk)"}</dd>
          </div>
        </dl>

        {cloudinaryStatus?.hasPlaceholders && (
          <div className="alert alert-error" style={{ fontSize: "0.88rem" }}>
            Your <code>CLOUDINARY_URL</code> still has placeholder text (like <code>&lt;your_api_secret&gt;</code>). Replace it with your real API Secret in Heroku Config Vars!
          </div>
        )}

        <div>
          <button type="button" className="btn btn-brass btn-sm" disabled={cloudBusy} onClick={verifyCloudinary} id="verify-cloudinary-btn">
            {cloudBusy ? "Checking Cloudinary…" : "Verify Cloudinary Connection"}
          </button>
        </div>

        {cloudResult && (
          <div className={`alert ${cloudResult.ok ? "alert-success" : "alert-error"}`} style={{ fontSize: "0.88rem" }}>
            <strong>{cloudResult.ok ? "Success:" : "Cloudinary Issue:"}</strong> {cloudResult.message}
            {cloudResult.hint && <div style={{ marginTop: "0.35rem" }}><strong>Fix hint:</strong> {cloudResult.hint}</div>}
          </div>
        )}
      </section>

      {/* SEO & AI Search (Google, Bing, ChatGPT, Gemini, Perplexity) */}
      <section className="panel" id="seo-diagnostics" style={{ display: "grid", gap: "1rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
          <div>
            <span className="eyebrow">SEO &amp; AI Search Optimization (GEO / AEO)</span>
            <h2 style={{ fontSize: "1.25rem", margin: "0.2rem 0 0" }}>Search Engines &amp; AI Model Discovery</h2>
          </div>
          <span className="badge badge-PAID">ACTIVE</span>
        </div>

        <p className="muted" style={{ margin: 0, fontSize: "0.88rem" }}>
          Dynamic XML Sitemap, Schema.org JSON-LD (Organization, Products, Reviews, FAQ, Custom Fabrication Service), and live <code>/llms.txt</code> AI knowledge files are active for Google, Bing, ChatGPT, Gemini, Perplexity &amp; Claude.
        </p>

        <dl className="order-meta" style={{ fontSize: "0.86rem" }}>
          <div>
            <dt>Canonical Domain</dt>
            <dd>{seoStatus?.baseUrl || "https://www.metalcanvas.me"}</dd>
          </div>
          <div>
            <dt>Google Search Console Tag</dt>
            <dd>{seoStatus?.googleVerified ? "Configured ✓" : "Set code above"}</dd>
          </div>
          <div>
            <dt>Bing / Edge / DuckDuckGo Tag</dt>
            <dd>
              {seoStatus?.bingVerified || form.bingVerification
                ? "Configured ✓"
                : "Paste Bing code above or import from Google Search Console at bing.com/webmasters"}
            </dd>
          </div>
          <div>
            <dt>IndexNow Key (Instant Bing Indexing)</dt>
            <dd>Active ✓</dd>
          </div>
        </dl>

        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
          <button
            type="button"
            className="btn btn-brass btn-sm"
            disabled={indexBusy}
            onClick={submitIndexNow}
            id="submit-indexnow-btn"
          >
            {indexBusy ? "Submitting to Bing & Search Engines…" : "Submit Site to Bing & Search Engines Now (IndexNow)"}
          </button>
          <a href="/admin/customize?tab=about" className="btn btn-ghost btn-sm">
            Add Google Business / Social Links (sameAs) →
          </a>
          <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
            View sitemap.xml ↗
          </a>
          <a href="/robots.txt" target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
            View robots.txt ↗
          </a>
          <a href="/llms.txt" target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
            View llms.txt ↗
          </a>
        </div>

        {indexResult && (
          <div className={`alert ${indexResult.ok ? "alert-success" : "alert-error"}`} style={{ fontSize: "0.88rem" }}>
            <strong>{indexResult.ok ? "IndexNow Success:" : "IndexNow Notice:"}</strong> {indexResult.message}
          </div>
        )}
      </section>
    </div>
  );
}

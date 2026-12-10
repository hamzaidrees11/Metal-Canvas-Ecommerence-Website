"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  COURIERS,
  CUSTOM_PAYMENT_STATUSES,
  CUSTOM_STATUSES,
  computeCustomPaymentSplit,
  customPaymentStatusLabel,
  customStatusLabel,
  formatPKR,
  optimizeImageUrl,
  parseJsonArray,
  paymentLabel,
  splitCustomBrief,
} from "@/lib/store";
import { fetchJson } from "@/lib/fetch-safe";

function CustomRequestCard({ req }) {
  const router = useRouter();
  const [status, setStatus] = useState(req.status);
  const [quotedPrice, setQuotedPrice] = useState(req.quotedPrice ?? "");
  const [adminNotes, setAdminNotes] = useState(req.adminNotes || "");
  const [proofImage, setProofImage] = useState(req.proofImage || "");
  const [readyImage, setReadyImage] = useState(req.readyImage || "");
  const [paymentStatus, setPaymentStatus] = useState(req.paymentStatus || "UNPAID");
  const [courier, setCourier] = useState(req.courier || "");
  const [trackingNo, setTrackingNo] = useState(req.trackingNo || "");
  const [uploadingKey, setUploadingKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const [messages, setMessages] = useState(req.messages || []);
  const [msgText, setMsgText] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);

  const refImgs = parseJsonArray(req.referenceImgs);
  const brief = splitCustomBrief(req.description);
  const hasLegacySpecs = Boolean(req.dimensions || req.finish || req.budget || (req.quantity && req.quantity > 1));
  const liveQuoteNum = quotedPrice === "" ? 0 : Math.max(0, Math.round(Number(quotedPrice) || 0));
  const split = computeCustomPaymentSplit(liveQuoteNum);

  async function uploadAsset(e, kind) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingKey(kind);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const { ok, data, error: reqErr } = await fetchJson("/api/upload", {
        method: "POST",
        body: fd,
        timeoutMs: 30_000,
      });
      if (!ok) setError(reqErr || "Upload failed.");
      else if (kind === "proof") setProofImage(data.url);
      else setReadyImage(data.url);
    } finally {
      setUploadingKey("");
      e.target.value = "";
    }
  }

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError("");
    const { ok, error: reqErr } = await fetchJson(`/api/custom-requests/${req.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        status,
        quotedPrice: quotedPrice === "" ? null : Number(quotedPrice),
        adminNotes,
        proofImage,
        readyImage,
        paymentStatus,
        courier,
        trackingNo,
      }),
    });
    setSaving(false);
    if (!ok) return setError(reqErr || "Could not update.");
    setSaved(true);
    router.refresh();
  }

  async function sendChat(e) {
    e.preventDefault();
    if (!msgText.trim()) return;
    setSendingMsg(true);
    setError("");
    try {
      const { ok, data, error: reqErr } = await fetchJson(`/api/custom-requests/${req.id}`, {
        method: "PATCH",
        body: JSON.stringify({ newMessage: msgText }),
      });
      if (!ok) {
        setError(reqErr || "Could not send message.");
        return;
      }
      setMessages((prev) => [...prev, data.message]);
      setMsgText("");
    } finally {
      setSendingMsg(false);
    }
  }

  async function remove() {
    if (!confirm(`Delete custom request ${req.requestNo}?`)) return;
    await fetchJson(`/api/custom-requests/${req.id}`, { method: "DELETE" });
    router.refresh();
  }

  const needsAdminAttention =
    req.status === "NEW" ||
    req.paymentStatus === "PENDING_VERIFICATION" ||
    req.paymentStatus === "BALANCE_PENDING_VERIFICATION";

  return (
    <article className="order-card" style={{ borderLeft: needsAdminAttention ? "4px solid var(--brass)" : undefined }}>
      <div className="order-card-head">
        <div>
          <strong>{req.requestNo}</strong> · {req.itemType}{" "}
          <span className={`badge badge-${req.status}`}>{customStatusLabel(req.status)}</span>{" "}
          <span className={`badge badge-${req.paymentStatus || "UNPAID"}`}>
            {customPaymentStatusLabel(req.paymentStatus)}
          </span>
          <div className="muted" style={{ fontSize: "0.82rem", marginTop: "0.2rem" }}>
            {new Date(req.createdAt).toLocaleString("en-PK", {
              day: "numeric",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
            {req.quotedPrice
              ? ` · Quote: ${formatPKR(req.quotedPrice)} (60% Adv: ${formatPKR(computeCustomPaymentSplit(req.quotedPrice).advanceAmount)} · 40% Ready: ${formatPKR(computeCustomPaymentSplit(req.quotedPrice).balanceAmount)})`
              : ""}
          </div>
        </div>
        <div className="row-actions">
          <a href={`/track?orderNo=${encodeURIComponent(req.requestNo)}`} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
            Customer Portal ↗
          </a>
          <button type="button" className="btn btn-danger btn-sm" onClick={remove}>
            Delete
          </button>
        </div>
      </div>

      <div className="order-card-body">
        <div className="order-meta">
          <div>
            <dt>Customer</dt>
            <dd>
              <strong>{req.name}</strong> · {req.phone}
              <div className="muted">{req.email} · {req.city}</div>
            </dd>
          </div>
          {hasLegacySpecs && (
            <div>
              <dt>Specifications</dt>
              <dd>
                {req.dimensions && <div><strong>Dimensions:</strong> {req.dimensions}</div>}
                {req.finish && <div><strong>Finish:</strong> {req.finish}</div>}
                {(req.quantity > 1 || req.budget) && (
                  <div>
                    {req.quantity > 1 ? <><strong>Qty:</strong> {req.quantity}</> : null}
                    {req.quantity > 1 && req.budget ? " · " : ""}
                    {req.budget ? <><strong>Budget:</strong> {req.budget}</> : null}
                  </div>
                )}
              </dd>
            </div>
          )}
          {(req.advancePaymentMethod || req.paymentMethod) && (
            <div>
              <dt>Stage 1 · 60% Advance</dt>
              <dd>
                <strong>{paymentLabel(req.advancePaymentMethod || req.paymentMethod)}</strong>
                {req.cardLast4 && (req.advancePaymentMethod || req.paymentMethod) === "CARD"
                  ? ` (${req.cardBrand || "Card"} •••• ${req.cardLast4})`
                  : ""}
                {(req.advancePaymentRef || req.paymentRef) ? (
                  <div className="muted">Ref / TID: {req.advancePaymentRef || req.paymentRef}</div>
                ) : null}
                {req.advanceAmount ? <div className="muted">60% Amount: {formatPKR(req.advanceAmount)}</div> : null}
              </dd>
            </div>
          )}
          {req.balancePaymentMethod && (
            <div>
              <dt>Stage 2 · 40% Balance</dt>
              <dd>
                <strong>{paymentLabel(req.balancePaymentMethod)}</strong>
                {req.balancePaymentRef ? <div className="muted">Ref / TID: {req.balancePaymentRef}</div> : null}
                {req.balanceAmount ? <div className="muted">40% Amount: {formatPKR(req.balanceAmount)}</div> : null}
              </dd>
            </div>
          )}
        </div>

        <div className="demo-box" style={{ padding: "0.65rem 0.85rem", whiteSpace: "pre-wrap" }}>
          <strong>Design brief:</strong> {brief.text}
          {brief.referenceLink && (
            <div style={{ marginTop: "0.45rem" }}>
              <strong>Reference link:</strong>{" "}
              <a href={brief.referenceLink} target="_blank" rel="noopener noreferrer" className="link">
                {brief.referenceLink} ↗
              </a>
            </div>
          )}
        </div>

        {refImgs.length > 0 && (
          <div>
            <div className="muted" style={{ fontSize: "0.8rem", marginBottom: "0.4rem" }}>
              Customer reference photos ({refImgs.length}):
            </div>
            <div style={{ display: "flex", gap: "0.65rem", flexWrap: "wrap" }}>
              {refImgs.map((url) => (
                <a key={url} href={url} target="_blank" rel="noreferrer">
                  <img
                    src={optimizeImageUrl(url, 180)}
                    alt="Customer reference"
                    loading="lazy"
                    decoding="async"
                    style={{ width: 84, height: 84, objectFit: "cover", borderRadius: 8, border: "1px solid var(--line)" }}
                  />
                </a>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={save} style={{ display: "grid", gap: "0.75rem", paddingTop: "0.75rem", borderTop: "1px solid var(--line)" }}>
          <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center" }}>
            <select className="select inline-select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
              {CUSTOM_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {customStatusLabel(s)}
                </option>
              ))}
            </select>
            <select className="select inline-select" value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)} aria-label="Payment status">
              {CUSTOM_PAYMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  Pay: {customPaymentStatusLabel(s)}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="0"
              className="input"
              style={{ width: 155, padding: "0.4rem 0.65rem" }}
              placeholder="Total Quote PKR"
              value={quotedPrice}
              onChange={(e) => setQuotedPrice(e.target.value)}
            />
            <input
              type="text"
              className="input"
              style={{ flex: 1, minWidth: 200, padding: "0.4rem 0.65rem" }}
              placeholder="Workshop quote note (emailed to customer)…"
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
            />
          </div>

          {split.total > 0 && (
            <div className="muted" style={{ fontSize: "0.82rem" }}>
              <strong>Auto 60/40 Split:</strong> Mandatory 60% Advance = <strong>{formatPKR(split.advanceAmount)}</strong> (required before In Production) · Remaining 40% Balance = <strong>{formatPKR(split.balanceAmount)}</strong> (set status <em>Ready · 40% Due</em> when finished, verify <em>100% Paid</em> before Completed).
            </div>
          )}

          <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center" }}>
            <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer" }}>
              {uploadingKey === "proof" ? "Uploading proof…" : proofImage ? "Replace Proof Photo" : "+ Upload Digital Proof"}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => uploadAsset(e, "proof")} style={{ display: "none" }} disabled={Boolean(uploadingKey)} />
            </label>
            {proofImage && (
              <a href={proofImage} target="_blank" rel="noreferrer" className="link" style={{ fontSize: "0.84rem" }}>
                Proof ✓ ↗
              </a>
            )}
            <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer" }}>
              {uploadingKey === "ready" ? "Uploading photo…" : readyImage ? "Replace Finished Photo" : "+ Upload Finished Photo"}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => uploadAsset(e, "ready")} style={{ display: "none" }} disabled={Boolean(uploadingKey)} />
            </label>
            {readyImage && (
              <a href={readyImage} target="_blank" rel="noreferrer" className="link" style={{ fontSize: "0.84rem" }}>
                Finished ✓ ↗
              </a>
            )}
            <select className="select inline-select" value={courier} onChange={(e) => setCourier(e.target.value)} aria-label="Courier">
              <option value="">Courier…</option>
              {COURIERS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input
              type="text"
              className="input"
              style={{ width: 160, padding: "0.4rem 0.65rem" }}
              placeholder="Tracking #"
              value={trackingNo}
              onChange={(e) => setTrackingNo(e.target.value)}
            />
            <button type="submit" className="btn btn-brass btn-sm" disabled={saving || Boolean(uploadingKey)}>
              {saving ? "Saving…" : "Save & Email Customer"}
            </button>
            {saved && <span style={{ color: "var(--success)", fontSize: "0.82rem" }}>Saved &amp; emailed ✓</span>}
          </div>
          {error && <div className="alert alert-error">{error}</div>}
        </form>

        {/* Built-in Workshop Message Thread */}
        <div style={{ borderTop: "1px solid var(--line)", paddingTop: "0.75rem", display: "grid", gap: "0.55rem" }}>
          <strong style={{ fontSize: "0.88rem" }}>On-Website Customer Thread ({messages.length})</strong>
          {messages.length > 0 && (
            <div className="msg-thread">
              {messages.map((m) => (
                <div key={m.id} className={`msg-bubble ${m.senderRole === "ADMIN" ? "from-admin" : "from-customer"}`}>
                  <div style={{ fontSize: "0.74rem", opacity: 0.75 }}>
                    <strong>{m.senderName}</strong> ({m.senderRole}) ·{" "}
                    {new Date(m.createdAt).toLocaleString("en-PK", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                  </div>
                  <div style={{ fontSize: "0.88rem", whiteSpace: "pre-wrap" }}>{m.body}</div>
                </div>
              ))}
            </div>
          )}
          <form onSubmit={sendChat} style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <input
              type="text"
              className="input"
              style={{ flex: 1, minWidth: 220, padding: "0.4rem 0.65rem" }}
              placeholder="Message customer online (also sends email alert)…"
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
            />
            <button type="submit" className="btn btn-sm" disabled={sendingMsg || !msgText.trim()}>
              {sendingMsg ? "Sending…" : "Send Message"}
            </button>
          </form>
        </div>
      </div>
    </article>
  );
}

export default function AdminCustomOrdersClient({ requests }) {
  if (requests.length === 0) {
    return (
      <div className="empty">
        <h3>No custom design requests yet</h3>
        <p className="muted">When customers submit custom shelves, stands, partitions, or art briefs, they appear here for quoting, 60% advance approval, and 40% balance collection.</p>
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      {requests.map((r) => (
        <CustomRequestCard key={r.id} req={r} />
      ))}
    </div>
  );
}

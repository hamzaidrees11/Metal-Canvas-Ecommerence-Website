"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { COURIERS, CUSTOM_STATUSES, formatPKR, parseJsonArray, paymentLabel } from "@/lib/store";

const PAYMENT_STATUSES = ["UNPAID", "PENDING_VERIFICATION", "PAID"];

function CustomRequestCard({ req }) {
  const router = useRouter();
  const [status, setStatus] = useState(req.status);
  const [quotedPrice, setQuotedPrice] = useState(req.quotedPrice ?? "");
  const [adminNotes, setAdminNotes] = useState(req.adminNotes || "");
  const [proofImage, setProofImage] = useState(req.proofImage || "");
  const [paymentStatus, setPaymentStatus] = useState(req.paymentStatus || "UNPAID");
  const [courier, setCourier] = useState(req.courier || "");
  const [trackingNo, setTrackingNo] = useState(req.trackingNo || "");
  const [uploadingProof, setUploadingProof] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const [messages, setMessages] = useState(req.messages || []);
  const [msgText, setMsgText] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);

  const refImgs = parseJsonArray(req.referenceImgs);

  async function uploadProof(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProof(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Proof upload failed.");
      else setProofImage(data.url);
    } finally {
      setUploadingProof(false);
      e.target.value = "";
    }
  }

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError("");
    const res = await fetch(`/api/custom-requests/${req.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status,
        quotedPrice: quotedPrice === "" ? null : Number(quotedPrice),
        adminNotes,
        proofImage,
        paymentStatus,
        courier,
        trackingNo,
      }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) return setError(data.error || "Could not update.");
    setSaved(true);
    router.refresh();
  }

  async function sendChat(e) {
    e.preventDefault();
    if (!msgText.trim()) return;
    setSendingMsg(true);
    setError("");
    try {
      const res = await fetch(`/api/custom-requests/${req.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newMessage: msgText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not send message.");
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
    await fetch(`/api/custom-requests/${req.id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <article className="order-card" style={{ borderLeft: req.status === "NEW" || req.paymentStatus === "PENDING_VERIFICATION" ? "4px solid var(--brass)" : undefined }}>
      <div className="order-card-head">
        <div>
          <strong>{req.requestNo}</strong> · {req.itemType}{" "}
          <span className={`badge badge-${req.status}`}>{req.status.replace("_", " ")}</span>{" "}
          <span className={`badge badge-${req.paymentStatus || "UNPAID"}`}>{(req.paymentStatus || "UNPAID").replace("_", " ")}</span>
          <div className="muted" style={{ fontSize: "0.82rem", marginTop: "0.2rem" }}>
            {new Date(req.createdAt).toLocaleString("en-PK", {
              day: "numeric",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
            {req.quotedPrice ? ` · Quote: ${formatPKR(req.quotedPrice)}` : ""}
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
          <div>
            <dt>Specifications</dt>
            <dd>
              <div><strong>Dimensions:</strong> {req.dimensions || "Not specified"}</div>
              <div><strong>Finish:</strong> {req.finish || "Standard"}</div>
              <div><strong>Qty:</strong> {req.quantity}{req.budget ? ` · Budget: ${req.budget}` : ""}</div>
            </dd>
          </div>
          {req.paymentMethod && (
            <div>
              <dt>Online Payment</dt>
              <dd>
                <strong>{paymentLabel(req.paymentMethod)}</strong>
                {req.cardLast4 ? ` (${req.cardBrand || "Card"} •••• ${req.cardLast4})` : ""}
                {req.paymentRef ? <div className="muted">Ref / TID: {req.paymentRef}</div> : null}
                {req.paidAmount ? <div className="muted">Amount: {formatPKR(req.paidAmount)}</div> : null}
              </dd>
            </div>
          )}
        </div>

        <div className="demo-box" style={{ padding: "0.65rem 0.85rem" }}>
          <strong>Design brief:</strong> {req.description}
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
                    src={url}
                    alt="Customer reference"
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
                  {s.replace("_", " ")}
                </option>
              ))}
            </select>
            <select className="select inline-select" value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)} aria-label="Payment status">
              {PAYMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  Pay: {s.replace("_", " ")}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="0"
              className="input"
              style={{ width: 155, padding: "0.4rem 0.65rem" }}
              placeholder="Quoted PKR"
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

          <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center" }}>
            <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer" }}>
              {uploadingProof ? "Uploading proof…" : proofImage ? "Replace Proof Photo" : "+ Upload Digital Proof"}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadProof} style={{ display: "none" }} disabled={uploadingProof} />
            </label>
            {proofImage && (
              <a href={proofImage} target="_blank" rel="noreferrer" className="link" style={{ fontSize: "0.84rem" }}>
                View proof ✓ ↗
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
            <button type="submit" className="btn btn-brass btn-sm" disabled={saving || uploadingProof}>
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
        <p className="muted">When customers submit custom shelves, stands, partitions, or art briefs, they appear here for online quoting &amp; payment.</p>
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

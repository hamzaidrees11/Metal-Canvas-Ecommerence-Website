"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CUSTOM_STATUSES, formatPKR, parseJsonArray } from "@/lib/store";

function CustomRequestCard({ req }) {
  const router = useRouter();
  const [status, setStatus] = useState(req.status);
  const [quotedPrice, setQuotedPrice] = useState(req.quotedPrice ?? "");
  const [adminNotes, setAdminNotes] = useState(req.adminNotes || "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const refImgs = parseJsonArray(req.referenceImgs);

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError("");
    const res = await fetch(`/api/custom-requests/${req.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, quotedPrice: quotedPrice === "" ? null : Number(quotedPrice), adminNotes }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) return setError(data.error || "Could not update.");
    setSaved(true);
    router.refresh();
  }

  async function remove() {
    if (!confirm(`Delete custom request ${req.requestNo}?`)) return;
    await fetch(`/api/custom-requests/${req.id}`, { method: "DELETE" });
    router.refresh();
  }

  const waDigits = String(req.phone || "")
    .replace(/[^\d]/g, "")
    .replace(/^0/, "92");
  const waQuote = [
    `Assalam-o-Alaikum ${req.name}! Regarding your custom design ${req.requestNo} (${req.itemType}):`,
    quotedPrice ? `Estimated Quote: ${formatPKR(quotedPrice)}` : "",
    adminNotes ? `Note: ${adminNotes}` : "",
    "Reply here to confirm and we will share your digital drawing before crafting!",
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <article className="order-card" style={{ borderLeft: req.status === "NEW" ? "4px solid var(--brass)" : undefined }}>
      <div className="order-card-head">
        <div>
          <strong>{req.requestNo}</strong> · {req.itemType}{" "}
          <span className={`badge badge-${req.status}`}>{req.status.replace("_", " ")}</span>
          <div className="muted" style={{ fontSize: "0.82rem", marginTop: "0.2rem" }}>
            {new Date(req.createdAt).toLocaleString("en-PK", {
              day: "numeric",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </div>
        </div>
        <div className="row-actions">
          <a
            href={`https://wa.me/${waDigits}?text=${encodeURIComponent(waQuote)}`}
            target="_blank"
            rel="noreferrer"
            className="btn btn-brass btn-sm"
          >
            WhatsApp Quote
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
        </div>

        <div className="demo-box" style={{ padding: "0.65rem 0.85rem" }}>
          <strong>Design brief:</strong> {req.description}
        </div>

        {refImgs.length > 0 && (
          <div>
            <div className="muted" style={{ fontSize: "0.8rem", marginBottom: "0.4rem" }}>
              Uploaded reference photos ({refImgs.length}):
            </div>
            <div style={{ display: "flex", gap: "0.65rem", flexWrap: "wrap" }}>
              {refImgs.map((url) => (
                <a key={url} href={url} target="_blank" rel="noreferrer">
                  <img
                    src={url}
                    alt="Customer reference"
                    style={{ width: 92, height: 92, objectFit: "cover", borderRadius: 8, border: "1px solid var(--line)" }}
                  />
                </a>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={save} style={{ display: "grid", gap: "0.65rem", paddingTop: "0.75rem", borderTop: "1px solid var(--line)" }}>
          <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center" }}>
            <select className="select inline-select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
              {CUSTOM_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.replace("_", " ")}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="0"
              className="input"
              style={{ width: 170, padding: "0.4rem 0.65rem" }}
              placeholder="Quoted PKR"
              value={quotedPrice}
              onChange={(e) => setQuotedPrice(e.target.value)}
            />
            <input
              type="text"
              className="input"
              style={{ flex: 1, minWidth: 220, padding: "0.4rem 0.65rem" }}
              placeholder="Workshop note / lead time (emailed to customer)…"
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
            />
            <button type="submit" className="btn btn-sm" disabled={saving}>
              {saving ? "Saving…" : "Save & Notify"}
            </button>
            {saved && <span style={{ color: "var(--success)", fontSize: "0.82rem" }}>Saved ✓</span>}
          </div>
          {error && <div className="alert alert-error">{error}</div>}
        </form>
      </div>
    </article>
  );
}

export default function AdminCustomOrdersClient({ requests }) {
  if (requests.length === 0) {
    return (
      <div className="empty">
        <h3>No custom design requests yet</h3>
        <p className="muted">When customers submit custom shelves, stands, partitions, or art briefs, they appear here.</p>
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

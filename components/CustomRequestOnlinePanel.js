"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { courierTrackingUrl, formatPKR, paymentLabel } from "@/lib/store";
import { detectCardBrand, formatCardLabel, formatCardNumber } from "@/lib/card-utils";

const CUSTOM_STEPS = [
  { key: "NEW", label: "Brief Received", desc: "Reviewing specs" },
  { key: "QUOTED", label: "Quote & Proof", desc: "Ready to review" },
  { key: "APPROVED", label: "Approved & Paid", desc: "Queued to craft" },
  { key: "IN_PRODUCTION", label: "In Workshop", desc: "Cutting & welding" },
  { key: "COMPLETED", label: "Completed", desc: "Dispatched" },
];

export default function CustomRequestOnlinePanel({
  initialRequest,
  contact = "",
  savedCards = [],
  settings = {},
  loggedIn = false,
  onUpdated,
}) {
  const router = useRouter();
  const [req, setReq] = useState(initialRequest);
  const defaultCard = savedCards.find((c) => c.isDefault) || savedCards[0] || null;

  const [payMethod, setPayMethod] = useState("CARD");
  const [selectedCardId, setSelectedCardId] = useState(defaultCard ? String(defaultCard.id) : "new");
  const [newCard, setNewCard] = useState({ holderName: req.name || "", number: "", expMonth: "", expYear: "", cvv: "" });
  const [saveCard, setSaveCard] = useState(Boolean(loggedIn));
  const [paymentRef, setPaymentRef] = useState("");
  const [payBusy, setPayBusy] = useState(false);
  const [payErr, setPayErr] = useState("");
  const [paySuccess, setPaySuccess] = useState("");

  const [msgText, setMsgText] = useState("");
  const [msgBusy, setMsgBusy] = useState(false);
  const [msgErr, setMsgErr] = useState("");

  const currentIdx = CUSTOM_STEPS.findIndex((s) => s.key === req.status);
  const canPayOnline = Boolean(req.quotedPrice > 0 && req.paymentStatus === "UNPAID" && !["DECLINED", "COMPLETED"].includes(req.status));
  const trackUrl = courierTrackingUrl(req.courier, req.trackingNo);

  function syncUpdate(nextReq) {
    setReq(nextReq);
    if (onUpdated) onUpdated(nextReq);
    router.refresh();
  }

  async function submitApprovePay(e) {
    e.preventDefault();
    setPayErr("");
    setPaySuccess("");
    setPayBusy(true);
    try {
      const useSaved = payMethod === "CARD" && selectedCardId !== "new";
      const res = await fetch("/api/custom-requests/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "approve_pay",
          requestNo: req.requestNo,
          contact,
          paymentMethod: payMethod,
          paymentRef,
          savedCardId: useSaved ? Number(selectedCardId) : null,
          card: payMethod === "CARD" && !useSaved ? newCard : null,
          saveCard: Boolean(loggedIn && payMethod === "CARD" && !useSaved && saveCard),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPayErr(data.error || "Could not process approval & payment.");
        return;
      }
      syncUpdate(data.customRequest);
      setPaySuccess(
        payMethod === "CARD"
          ? "Quote approved & paid instantly! Our workshop has been notified automatically."
          : "Quote approved & payment TID submitted! We will verify and update you by email."
      );
    } finally {
      setPayBusy(false);
    }
  }

  async function declineQuote() {
    const reason = prompt("Optional reason for declining this quote (so our workshop can revise):");
    if (reason === null) return;
    setPayBusy(true);
    try {
      const res = await fetch("/api/custom-requests/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "decline",
          requestNo: req.requestNo,
          contact,
          reason,
        }),
      });
      const data = await res.json();
      if (res.ok && data.customRequest) syncUpdate(data.customRequest);
    } finally {
      setPayBusy(false);
    }
  }

  async function sendMessage(e) {
    e.preventDefault();
    if (!msgText.trim()) return;
    setMsgBusy(true);
    setMsgErr("");
    try {
      const res = await fetch("/api/custom-requests/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "message",
          requestNo: req.requestNo,
          contact,
          message: msgText,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsgErr(data.error || "Could not send message.");
        return;
      }
      setMsgText("");
      syncUpdate({ ...req, messages: [...(req.messages || []), data.message] });
    } finally {
      setMsgBusy(false);
    }
  }

  return (
    <div className="panel" style={{ display: "grid", gap: "1.25rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
        <div>
          <span className="eyebrow">Custom Design {req.requestNo}</span>
          <h2 style={{ margin: "0.25rem 0 0", fontSize: "1.45rem" }}>{req.itemType}</h2>
          <div className="muted" style={{ fontSize: "0.86rem" }}>
            {req.name} · {req.city} · Submitted{" "}
            {new Date(req.createdAt).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })}
          </div>
        </div>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
          <span className={`badge badge-${req.status}`}>{req.status.replace("_", " ")}</span>
          {req.paymentStatus && req.paymentStatus !== "UNPAID" && (
            <span className={`badge badge-${req.paymentStatus}`}>{req.paymentStatus.replace("_", " ")}</span>
          )}
          {req.quotedPrice ? <strong className="price">Quote: {formatPKR(req.quotedPrice)}</strong> : null}
        </div>
      </div>

      {req.status === "DECLINED" ? (
        <div className="alert alert-error">
          This custom design request was declined or closed. You can message our workshop below to revise specs or submit a new brief.
        </div>
      ) : (
        <div className="timeline" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))" }}>
          {CUSTOM_STEPS.map((step, idx) => (
            <div key={step.key} className={`timeline-step ${idx <= currentIdx ? "done" : ""}`}>
              <strong>{step.label}</strong>
              <span>{step.desc}</span>
            </div>
          ))}
        </div>
      )}

      <div className="order-meta">
        <div>
          <dt>Dimensions</dt>
          <dd>{req.dimensions || "To be advised"}</dd>
        </div>
        <div>
          <dt>Finish</dt>
          <dd>{req.finish || "Standard"}</dd>
        </div>
        <div>
          <dt>Quantity</dt>
          <dd>{req.quantity}</dd>
        </div>
        {req.paymentMethod && (
          <div>
            <dt>Payment</dt>
            <dd>
              {paymentLabel(req.paymentMethod)}
              {req.cardLast4 ? ` (${req.cardBrand || "Card"} •••• ${req.cardLast4})` : ""}
              {req.paymentRef ? <div className="muted" style={{ fontSize: "0.8rem" }}>Ref: {req.paymentRef}</div> : null}
            </dd>
          </div>
        )}
      </div>

      {req.trackingNo && (
        <div className="demo-box">
          <strong>Courier dispatch:</strong> {req.courier || "Courier"} · Tracking # <strong>{req.trackingNo}</strong>
          {trackUrl && (
            <>
              {" · "}
              <a href={trackUrl} target="_blank" rel="noreferrer" className="link">
                Track live parcel ↗
              </a>
            </>
          )}
        </div>
      )}

      <div className="demo-box">
        <strong>Your design brief:</strong> {req.description}
      </div>

      {req.proofImage && (
        <div style={{ display: "grid", gap: "0.5rem" }}>
          <strong style={{ fontSize: "0.95rem" }}>Digital Workshop Proof / Drawing</strong>
          <a href={req.proofImage} target="_blank" rel="noreferrer" style={{ maxWidth: 420 }}>
            <img
              src={req.proofImage}
              alt="Digital workshop proof"
              style={{ width: "100%", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)" }}
            />
          </a>
        </div>
      )}

      {req.adminNotes && (
        <div className="alert alert-success">
          <strong>Workshop note:</strong> {req.adminNotes}
        </div>
      )}

      {paySuccess && <div className="alert alert-success">{paySuccess}</div>}

      {canPayOnline && (
        <form
          onSubmit={submitApprovePay}
          style={{
            display: "grid",
            gap: "0.9rem",
            padding: "1.1rem",
            borderRadius: "var(--radius)",
            border: "1.5px solid var(--brass)",
            background: "var(--surface)",
          }}
        >
          <div>
            <span className="eyebrow">Approve Quote &amp; Pay Online</span>
            <h3 style={{ margin: "0.2rem 0 0", fontSize: "1.2rem" }}>
              Total Quote: {formatPKR(req.quotedPrice)}
            </h3>
            <p className="muted" style={{ margin: "0.2rem 0 0", fontSize: "0.86rem" }}>
              Approve your custom proof and pay directly online to start crafting in our Lahore workshop.
            </p>
          </div>

          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            {[
              { id: "CARD", label: defaultCard ? "⚡ 1-Click Card" : "Credit / Debit Card" },
              { id: "EASYPAISA", label: "Easypaisa" },
              { id: "BANK", label: "Bank Transfer" },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                className={`btn btn-sm ${payMethod === m.id ? "btn-brass" : "btn-ghost"}`}
                onClick={() => setPayMethod(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>

          {payMethod === "CARD" && (
            <div style={{ display: "grid", gap: "0.65rem" }}>
              {savedCards.length > 0 && (
                <div style={{ display: "grid", gap: "0.4rem" }}>
                  {savedCards.map((c) => (
                    <label
                      key={c.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "0.55rem",
                        padding: "0.55rem 0.7rem",
                        border: selectedCardId === String(c.id) ? "1.5px solid var(--brass)" : "1px solid var(--line)",
                        borderRadius: "var(--radius-sm)",
                        cursor: "pointer",
                      }}
                    >
                      <input type="radio" name={`cr-card-${req.requestNo}`} checked={selectedCardId === String(c.id)} onChange={() => setSelectedCardId(String(c.id))} />
                      <strong>{formatCardLabel(c)}</strong>
                    </label>
                  ))}
                  <label style={{ display: "flex", alignItems: "center", gap: "0.55rem", cursor: "pointer", fontSize: "0.88rem" }}>
                    <input type="radio" name={`cr-card-${req.requestNo}`} checked={selectedCardId === "new"} onChange={() => setSelectedCardId("new")} />
                    <span>+ Enter a new Visa / Mastercard / PayPak card</span>
                  </label>
                </div>
              )}

              {(savedCards.length === 0 || selectedCardId === "new") && (
                <div className="form-grid">
                  <div className="field full">
                    <label>Cardholder name *</label>
                    <input className="input" required value={newCard.holderName} onChange={(e) => setNewCard((c) => ({ ...c, holderName: e.target.value }))} />
                  </div>
                  <div className="field full">
                    <label style={{ display: "flex", justifyContent: "space-between" }}>
                      <span>Card number *</span>
                      {newCard.number.replace(/\D/g, "").length >= 1 && <span className="eyebrow">{detectCardBrand(newCard.number)}</span>}
                    </label>
                    <input
                      className="input"
                      required
                      inputMode="numeric"
                      placeholder="4242 4242 4242 4242"
                      value={newCard.number}
                      onChange={(e) => setNewCard((c) => ({ ...c, number: formatCardNumber(e.target.value) }))}
                    />
                  </div>
                  <div className="field">
                    <label>Exp MM *</label>
                    <input className="input" required maxLength={2} placeholder="08" value={newCard.expMonth} onChange={(e) => setNewCard((c) => ({ ...c, expMonth: e.target.value.replace(/\D/g, "").slice(0, 2) }))} />
                  </div>
                  <div className="field">
                    <label>Exp YYYY *</label>
                    <input className="input" required maxLength={4} placeholder="2028" value={newCard.expYear} onChange={(e) => setNewCard((c) => ({ ...c, expYear: e.target.value.replace(/\D/g, "").slice(0, 4) }))} />
                  </div>
                  <div className="field">
                    <label>CVV *</label>
                    <input className="input" type="password" required maxLength={4} placeholder="•••" value={newCard.cvv} onChange={(e) => setNewCard((c) => ({ ...c, cvv: e.target.value.replace(/\D/g, "").slice(0, 4) }))} />
                  </div>
                  {loggedIn && (
                    <label className="field full" style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: "0.5rem" }}>
                      <input type="checkbox" checked={saveCard} onChange={(e) => setSaveCard(e.target.checked)} />
                      <span style={{ fontSize: "0.85rem" }}>Save card for 1-click checkout</span>
                    </label>
                  )}
                </div>
              )}
            </div>
          )}

          {payMethod === "EASYPAISA" && (
            <div className="field">
              <p className="hint" style={{ marginTop: 0 }}>{settings.easypaisaNote || "Transfer the quoted amount via Easypaisa and enter your TID below."}</p>
              <label>Easypaisa Transaction ID (TID) *</label>
              <input className="input" required placeholder="e.g. 0123456789" value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} />
            </div>
          )}

          {payMethod === "BANK" && (
            <div className="field">
              <p className="hint" style={{ marginTop: 0 }}>{settings.bankNote || "Transfer the quoted amount to our bank account and enter the reference below."}</p>
              <label>Bank Transfer Reference *</label>
              <input className="input" required placeholder="e.g. IBFT-987654" value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} />
            </div>
          )}

          {payErr && <div className="alert alert-error">{payErr}</div>}

          <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
            <button type="submit" className="btn btn-brass btn-sm" disabled={payBusy}>
              {payBusy ? "Processing…" : `Approve & Pay ${formatPKR(req.quotedPrice)}`}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={payBusy} onClick={declineQuote}>
              Decline / Request Revision
            </button>
          </div>
        </form>
      )}

      {/* Built-in On-Website Workshop Message Thread */}
      <div style={{ borderTop: "1px solid var(--line)", paddingTop: "1rem", display: "grid", gap: "0.75rem" }}>
        <strong style={{ fontSize: "1rem" }}>Workshop Messages ({(req.messages || []).length})</strong>
        {(req.messages || []).length === 0 ? (
          <p className="muted" style={{ margin: 0, fontSize: "0.86rem" }}>
            Need sizing changes or a different finish? Message our workshop directly here — replies are emailed to you automatically.
          </p>
        ) : (
          <div className="msg-thread">
            {req.messages.map((m) => (
              <div key={m.id} className={`msg-bubble ${m.senderRole === "ADMIN" ? "from-admin" : "from-customer"}`}>
                <div style={{ fontSize: "0.76rem", opacity: 0.75, marginBottom: "0.2rem" }}>
                  <strong>{m.senderName}</strong> ({m.senderRole === "ADMIN" ? "Workshop" : "You"}) ·{" "}
                  {new Date(m.createdAt).toLocaleString("en-PK", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                </div>
                <div style={{ whiteSpace: "pre-wrap", fontSize: "0.9rem" }}>{m.body}</div>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={sendMessage} style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <input
            type="text"
            className="input"
            style={{ flex: 1, minWidth: 220 }}
            placeholder="Write a message to our workshop team…"
            value={msgText}
            onChange={(e) => setMsgText(e.target.value)}
            maxLength={1500}
          />
          <button type="submit" className="btn btn-sm" disabled={msgBusy || !msgText.trim()}>
            {msgBusy ? "Sending…" : "Send message"}
          </button>
        </form>
        {msgErr && <div className="alert alert-error">{msgErr}</div>}
      </div>
    </div>
  );
}

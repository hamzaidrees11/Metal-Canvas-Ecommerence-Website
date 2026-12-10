"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  customPaymentStatusLabel,
  customStatusLabel,
  formatPKR,
  getCustomPaymentState,
  optimizeImageUrl,
  paymentLabel,
  splitCustomBrief,
} from "@/lib/store";
import { detectCardBrand, formatCardLabel, formatCardNumber, validateCardInput } from "@/lib/card-utils";
import { PAKISTAN_BANKS, extractBankAccountNumber, validateBankTransferInput } from "@/lib/payment-validation";
import { sanitizeNameInput } from "@/lib/auth-validation";
import { splitAdminNotesAndReceipt } from "@/lib/custom-receipt";
import { fetchJson } from "@/lib/fetch-safe";
import CustomReceiptSheet from "./CustomReceiptSheet";

const CUSTOM_STEPS = [
  { key: "NEW", label: "Brief Received", desc: "Reviewing specs" },
  { key: "QUOTED", label: "Quote & Proof", desc: "60% advance due" },
  { key: "APPROVED", label: "60% Advance", desc: "Order confirmed" },
  { key: "IN_PRODUCTION", label: "In Workshop", desc: "Cutting & welding" },
  { key: "READY_FOR_BALANCE", label: "Product Ready", desc: "40% balance due" },
  { key: "COMPLETED", label: "Dispatched", desc: "100% paid" },
];

export default function CustomRequestOnlinePanel({
  initialRequest,
  contact = "",
  savedCards = [],
  settings = {},
  brand = null,
  loggedIn = false,
  onUpdated,
}) {
  const router = useRouter();
  const [req, setReq] = useState(initialRequest);
  const defaultCard = savedCards.find((c) => c.isDefault) || savedCards[0] || null;
  const cardEnabled = Boolean(settings?.cardPaymentEnabled);

  const [payMethod, setPayMethod] = useState("BANK");
  const activePayMethod = !cardEnabled && payMethod === "CARD" ? "BANK" : payMethod;
  const [selectedCardId, setSelectedCardId] = useState(defaultCard ? String(defaultCard.id) : "new");
  const [newCard, setNewCard] = useState({ holderName: req.name || "", number: "", expMonth: "", expYear: "", cvv: "" });
  const [saveCard, setSaveCard] = useState(Boolean(loggedIn));
  const [senderBank, setSenderBank] = useState("");
  const [senderName, setSenderName] = useState(req.name || "");
  const [paymentRef, setPaymentRef] = useState("");
  const [copiedBank, setCopiedBank] = useState(false);
  const [payBusy, setPayBusy] = useState(false);
  const [payErr, setPayErr] = useState("");
  const [paySuccess, setPaySuccess] = useState("");

  const [msgText, setMsgText] = useState("");
  const [msgBusy, setMsgBusy] = useState(false);
  const [msgErr, setMsgErr] = useState("");

  const currentIdx = CUSTOM_STEPS.findIndex((s) => s.key === req.status);
  const pay = getCustomPaymentState(req);
  const activeStage = pay.canPayAdvance ? "ADVANCE" : pay.canPayBalance ? "BALANCE" : null;
  const activeAmount = activeStage === "ADVANCE" ? pay.advanceAmount : activeStage === "BALANCE" ? pay.balanceAmount : 0;
  const brief = splitCustomBrief(req.description);
  const { notes: plainWorkshopNotes, receipt: officialReceipt } = splitAdminNotesAndReceipt(req.adminNotes);
  const hasMetaTiles = Boolean(
    req.dimensions ||
      req.finish ||
      (req.quantity && req.quantity > 1) ||
      req.advancePaymentMethod ||
      req.paymentMethod ||
      req.balancePaymentMethod
  );

  function syncUpdate(nextReq) {
    setReq(nextReq);
    if (onUpdated) onUpdated(nextReq);
    router.refresh();
  }

  async function submitMilestonePayment(e) {
    e.preventDefault();
    if (!activeStage || payBusy) return;
    setPayErr("");
    setPaySuccess("");

    const useSaved = activePayMethod === "CARD" && selectedCardId !== "new";
    if (activePayMethod === "CARD" && !useSaved) {
      const cardCheck = validateCardInput(newCard);
      if (!cardCheck.valid) {
        setPayErr(cardCheck.error);
        return;
      }
    }
    if (activePayMethod === "BANK") {
      const bankCheck = validateBankTransferInput({ senderBank, senderName, paymentRef }, { requireSenderDetails: true });
      if (!bankCheck.ok) {
        setPayErr(bankCheck.error);
        return;
      }
    }

    setPayBusy(true);
    try {
      const action = activeStage === "ADVANCE" ? "approve_pay" : "pay_balance";
      const { ok, data, error } = await fetchJson("/api/custom-requests/action", {
        method: "POST",
        body: JSON.stringify({
          action,
          requestNo: req.requestNo,
          contact,
          paymentMethod: activePayMethod,
          paymentRef,
          senderBank: activePayMethod === "BANK" ? senderBank : "",
          senderName: activePayMethod === "BANK" ? senderName : "",
          savedCardId: useSaved ? Number(selectedCardId) : null,
          card: activePayMethod === "CARD" && !useSaved ? newCard : null,
          saveCard: Boolean(loggedIn && activePayMethod === "CARD" && !useSaved && saveCard),
        }),
      });
      if (!ok) {
        setPayErr(error || "Could not process payment.");
        return;
      }
      if (data.gatewayRedirectUrl) {
        window.location.href = data.gatewayRedirectUrl;
        return;
      }
      setPaymentRef("");
      syncUpdate(data.customRequest);
      if (activeStage === "ADVANCE") {
        setPaySuccess(
          payMethod === "CARD"
            ? `60% advance (${formatPKR(pay.advanceAmount)}) paid instantly! Our workshop can now start crafting your custom piece. Remaining 40% (${formatPKR(pay.balanceAmount)}) will be payable when ready.`
            : `60% advance TID (${formatPKR(pay.advanceAmount)}) submitted! Workshop fabrication will begin as soon as our team verifies your transfer.`
        );
      } else {
        setPaySuccess(
          payMethod === "CARD"
            ? `Remaining 40% balance (${formatPKR(pay.balanceAmount)}) paid instantly! Your custom order is now 100% paid and queued for dispatch.`
            : `Remaining 40% balance TID (${formatPKR(pay.balanceAmount)}) submitted! Once verified, your order will be dispatched with live courier tracking.`
        );
      }
    } finally {
      setPayBusy(false);
    }
  }

  async function declineQuote() {
    const reason = prompt("Optional reason for declining this quote (so our workshop can revise):");
    if (reason === null) return;
    setPayBusy(true);
    try {
      const { ok, data } = await fetchJson("/api/custom-requests/action", {
        method: "POST",
        body: JSON.stringify({
          action: "decline",
          requestNo: req.requestNo,
          contact,
          reason,
        }),
      });
      if (ok && data?.customRequest) syncUpdate(data.customRequest);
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
      const { ok, data, error } = await fetchJson("/api/custom-requests/action", {
        method: "POST",
        body: JSON.stringify({
          action: "message",
          requestNo: req.requestNo,
          contact,
          message: msgText,
        }),
      });
      if (!ok) {
        setMsgErr(error || "Could not send message.");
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
          <span className={`badge badge-${req.status}`}>{customStatusLabel(req.status)}</span>
          <span className={`badge badge-${req.paymentStatus || "UNPAID"}`}>
            {customPaymentStatusLabel(req.paymentStatus)}
          </span>
          {req.quotedPrice ? <strong className="price">Quote: {formatPKR(req.quotedPrice)}</strong> : null}
        </div>
      </div>

      {req.status === "DECLINED" ? (
        <div className="alert alert-error">
          This custom design request was declined or closed. You can message our workshop below to revise specs or submit a new brief.
        </div>
      ) : (
        <div className="timeline" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))" }}>
          {CUSTOM_STEPS.map((step, idx) => (
            <div key={step.key} className={`timeline-step ${idx <= currentIdx ? "done" : ""}`}>
              <strong>{step.label}</strong>
              <span>{step.desc}</span>
            </div>
          ))}
        </div>
      )}

      {/* 60% Mandatory Advance / 40% On-Readiness Milestone Payment Summary */}
      {pay.total > 0 && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))",
            gap: "0.75rem",
            padding: "0.95rem 1.05rem",
            borderRadius: "var(--radius)",
            background: "var(--bg)",
            border: "1px solid var(--line)",
          }}
        >
          <div>
            <span className="muted" style={{ fontSize: "0.76rem", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Total Quote
            </span>
            <div className="price" style={{ fontSize: "1.12rem", marginTop: "0.15rem" }}>
              {formatPKR(pay.total)}
            </div>
            <span className="muted" style={{ fontSize: "0.78rem" }}>
              Paid so far: {formatPKR(pay.paidSoFar)}
            </span>
          </div>
          <div>
            <span className="muted" style={{ fontSize: "0.76rem", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Stage 1 · 60% Advance (Mandatory)
            </span>
            <div className="price" style={{ fontSize: "1.12rem", marginTop: "0.15rem" }}>
              {formatPKR(pay.advanceAmount)}
            </div>
            <span
              style={{
                fontSize: "0.78rem",
                fontWeight: 600,
                color: pay.isAdvancePaid ? "var(--success)" : "var(--brass-dark)",
              }}
            >
              {pay.isAdvancePaid
                ? "✓ Paid & verified"
                : pay.isAdvancePending
                ? "⏳ Pending verification"
                : "Required before crafting starts"}
            </span>
          </div>
          <div>
            <span className="muted" style={{ fontSize: "0.76rem", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Stage 2 · 40% Final Balance
            </span>
            <div className="price" style={{ fontSize: "1.12rem", marginTop: "0.15rem" }}>
              {formatPKR(pay.balanceAmount)}
            </div>
            <span
              style={{
                fontSize: "0.78rem",
                fontWeight: 600,
                color: pay.isBalancePaid ? "var(--success)" : pay.requiresBalanceNow ? "var(--danger)" : "var(--muted)",
              }}
            >
              {pay.isBalancePaid
                ? "✓ Paid & verified"
                : pay.isBalancePending
                ? "⏳ Pending verification"
                : pay.requiresBalanceNow
                ? "⚡ Product ready — due now"
                : "Payable when product is ready"}
            </span>
          </div>
        </div>
      )}

      {hasMetaTiles && (
        <div className="order-meta">
          {req.dimensions && (
            <div>
              <dt>Dimensions</dt>
              <dd>{req.dimensions}</dd>
            </div>
          )}
          {req.finish && (
            <div>
              <dt>Finish</dt>
              <dd>{req.finish}</dd>
            </div>
          )}
          {req.quantity > 1 && (
            <div>
              <dt>Quantity</dt>
              <dd>{req.quantity}</dd>
            </div>
          )}
          {(req.advancePaymentMethod || req.paymentMethod) && (
            <div>
              <dt>60% Advance Payment</dt>
              <dd>
                {paymentLabel(req.advancePaymentMethod || req.paymentMethod)}
                {req.cardLast4 && (req.advancePaymentMethod || req.paymentMethod) === "CARD"
                  ? ` (${req.cardBrand || "Card"} •••• ${req.cardLast4})`
                  : ""}
                {(req.advancePaymentRef || req.paymentRef) ? (
                  <div className="muted" style={{ fontSize: "0.8rem" }}>
                    Ref: {req.advancePaymentRef || req.paymentRef}
                  </div>
                ) : null}
              </dd>
            </div>
          )}
          {req.balancePaymentMethod && (
            <div>
              <dt>40% Balance Payment</dt>
              <dd>
                {paymentLabel(req.balancePaymentMethod)}
                {req.balancePaymentRef ? (
                  <div className="muted" style={{ fontSize: "0.8rem" }}>
                    Ref: {req.balancePaymentRef}
                  </div>
                ) : null}
              </dd>
            </div>
          )}
        </div>
      )}

      {officialReceipt && (
        <div style={{ display: "grid", gap: "0.6rem" }} id={`customer-official-receipt-${req.requestNo}`}>
          <div className="no-print" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
            <strong style={{ fontSize: "0.98rem" }}>Metal Canvas Original Receipt &amp; Cost Breakdown</strong>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => window.print()}
            >
              Print / Save Receipt (PDF)
            </button>
          </div>
          <CustomReceiptSheet
            request={req}
            receipt={officialReceipt}
            settings={settings}
            brand={brand}
            compact
          />
        </div>
      )}

      <div className="demo-box" style={{ whiteSpace: "pre-wrap" }}>
        <strong>Your design brief:</strong> {brief.text}
        {brief.referenceLink && (
          <div style={{ marginTop: "0.45rem" }}>
            <strong>Reference link:</strong>{" "}
            <a href={brief.referenceLink} target="_blank" rel="noopener noreferrer" className="link">
              {brief.referenceLink} ↗
            </a>
          </div>
        )}
      </div>

      {req.proofImage && (
        <div style={{ display: "grid", gap: "0.5rem" }}>
          <strong style={{ fontSize: "0.95rem" }}>Digital Workshop Proof / Drawing</strong>
          <a href={req.proofImage} target="_blank" rel="noreferrer" style={{ maxWidth: 420 }}>
            <img
              src={optimizeImageUrl(req.proofImage, 800)}
              alt="Digital workshop proof"
              loading="lazy"
              decoding="async"
              style={{ width: "100%", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)" }}
            />
          </a>
        </div>
      )}

      {req.readyImage && (
        <div style={{ display: "grid", gap: "0.5rem" }}>
          <strong style={{ fontSize: "0.95rem", color: "var(--success)" }}>
            ✓ Finished Custom Piece — Ready for Final 40% Payment &amp; Delivery
          </strong>
          <a href={req.readyImage} target="_blank" rel="noreferrer" style={{ maxWidth: 420 }}>
            <img
              src={optimizeImageUrl(req.readyImage, 800)}
              alt="Finished custom metalwork ready for delivery"
              loading="lazy"
              decoding="async"
              style={{ width: "100%", borderRadius: "var(--radius-sm)", border: "1.5px solid var(--brass)" }}
            />
          </a>
        </div>
      )}

      {plainWorkshopNotes && !officialReceipt && (
        <div className="alert alert-success">
          <strong>Workshop note:</strong> {plainWorkshopNotes}
        </div>
      )}

      {pay.isAdvancePending && (
        <div className="demo-box">
          <strong>⏳ 60% Advance Verification Pending:</strong> We have received your advance payment reference (
          {req.advancePaymentRef || req.paymentRef}). Our team will verify it shortly and begin workshop production.
        </div>
      )}

      {pay.isBalancePending && (
        <div className="demo-box">
          <strong>⏳ 40% Final Balance Verification Pending:</strong> We have received your balance payment reference (
          {req.balancePaymentRef}). Once verified, we will dispatch your piece immediately.
        </div>
      )}

      {paySuccess && <div className="alert alert-success">{paySuccess}</div>}

      {activeStage && (
        <form
          onSubmit={submitMilestonePayment}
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
            <span className="eyebrow">
              {activeStage === "ADVANCE"
                ? "Step 1 of 2 · Mandatory 60% Advance"
                : pay.requiresBalanceNow
                ? "Step 2 of 2 · Your Custom Piece Is Ready!"
                : "Step 2 of 2 · Pay Remaining 40% Balance"}
            </span>
            <h3 style={{ margin: "0.2rem 0 0", fontSize: "1.2rem" }}>
              {activeStage === "ADVANCE"
                ? `Pay 60% Advance Now: ${formatPKR(pay.advanceAmount)}`
                : `Pay Remaining 40% Balance: ${formatPKR(pay.balanceAmount)}`}
            </h3>
            <p className="muted" style={{ margin: "0.25rem 0 0", fontSize: "0.86rem" }}>
              {activeStage === "ADVANCE"
                ? `Total quote is ${formatPKR(pay.total)}. A mandatory 60% advance (${formatPKR(pay.advanceAmount)}) starts fabrication in our workshop. The remaining 40% (${formatPKR(pay.balanceAmount)}) is payable once your product is ready before dispatch.`
                : `Your 60% advance (${formatPKR(pay.advanceAmount)}) is confirmed. Pay the remaining 40% balance (${formatPKR(pay.balanceAmount)}) online to complete your ${formatPKR(pay.total)} order for immediate dispatch.`}
            </p>
          </div>

          {cardEnabled && (
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              {[
                { id: "BANK", label: "Bank Transfer" },
                { id: "CARD", label: defaultCard ? "⚡ Credit / Debit Card" : "Credit / Debit Card" },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`btn btn-sm ${activePayMethod === m.id ? "btn-brass" : "btn-ghost"}`}
                  onClick={() => setPayMethod(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}

          {cardEnabled && activePayMethod === "CARD" && (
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
                    <input className="input" required maxLength={50} value={newCard.holderName} onChange={(e) => setNewCard((c) => ({ ...c, holderName: sanitizeNameInput(e.target.value) }))} />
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

          {activePayMethod === "BANK" && (() => {
            const bankNoteText = settings.bankNote || "Send via Bank Transfer and enter your details below.";
            const bankAccountOnly = extractBankAccountNumber(bankNoteText);
            async function copyCustomBankAccount() {
              if (!bankAccountOnly) return;
              try {
                if (navigator.clipboard?.writeText) {
                  await navigator.clipboard.writeText(bankAccountOnly);
                } else {
                  const ta = document.createElement("textarea");
                  ta.value = bankAccountOnly;
                  ta.setAttribute("readonly", "");
                  ta.style.position = "fixed";
                  ta.style.opacity = "0";
                  document.body.appendChild(ta);
                  ta.select();
                  document.execCommand("copy");
                  document.body.removeChild(ta);
                }
                setCopiedBank(true);
                setTimeout(() => setCopiedBank(false), 2500);
              } catch {}
            }
            return (
            <div className="form-grid">
              <div className="field full">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.3rem" }}>
                  <p className="hint" style={{ margin: 0 }}>
                    Transfer <strong>{formatPKR(activeAmount)}</strong> ({activeStage === "ADVANCE" ? "60% Advance" : "40% Balance"})
                  </p>
                  {bankAccountOnly && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={copyCustomBankAccount}>
                      {copiedBank ? "Account copied ✓" : "Copy account no."}
                    </button>
                  )}
                </div>
                {bankAccountOnly && (
                  <div style={{ fontSize: "0.84rem", fontWeight: 700, marginBottom: "0.25rem" }}>
                    Account / IBAN: <code style={{ userSelect: "all" }}>{bankAccountOnly}</code>
                  </div>
                )}
                <p className="hint" style={{ margin: 0 }}>{bankNoteText}</p>
              </div>
              <div className="field">
                <label>Your Bank *</label>
                <select className="select" required value={senderBank} onChange={(e) => setSenderBank(e.target.value)}>
                  <option value="">Select your bank…</option>
                  {PAKISTAN_BANKS.map((bk) => (
                    <option key={bk} value={bk}>
                      {bk}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Sender Account Title *</label>
                <input className="input" required maxLength={50} placeholder="Name on sending account" value={senderName} onChange={(e) => setSenderName(sanitizeNameInput(e.target.value))} />
              </div>
              <div className="field full">
                <label>Bank Transfer Reference / IBFT / Raast TID *</label>
                <input className="input" required placeholder="e.g. IBFT-84920194" value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} />
              </div>
            </div>
            );
          })()}

          {payErr && <div className="alert alert-error">{payErr}</div>}

          <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
            <button type="submit" className="btn btn-brass btn-sm" disabled={payBusy}>
              {payBusy
                ? "Processing…"
                : activeStage === "ADVANCE"
                ? `Approve & Pay 60% Advance (${formatPKR(pay.advanceAmount)})`
                : `Pay Remaining 40% Balance (${formatPKR(pay.balanceAmount)})`}
            </button>
            {activeStage === "ADVANCE" && (
              <button type="button" className="btn btn-ghost btn-sm" disabled={payBusy} onClick={declineQuote}>
                Decline / Request Revision
              </button>
            )}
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

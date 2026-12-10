"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  customPaymentStatusLabel,
  customStatusLabel,
  formatPKR,
  optimizeImageUrl,
  parseJsonArray,
  paymentLabel,
  splitCustomBrief,
} from "@/lib/store";
import { detectCardBrand, formatCardLabel, formatCardNumber, validateCardInput } from "@/lib/card-utils";
import { PAKISTAN_BANKS, extractBankAccountNumber, validateBankTransferInput } from "@/lib/payment-validation";
import { sanitizeNameInput } from "@/lib/auth-validation";
import { splitAdminNotesAndReceipt } from "@/lib/custom-receipt";
import { CUSTOM_STAGE_STEPS, getCustomStageProgress } from "@/lib/custom-stages";
import { fetchJson } from "@/lib/fetch-safe";
import CustomReceiptSheet from "./CustomReceiptSheet";

function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" });
}

function fmtDateTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-PK", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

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
  const [copiedReqNo, setCopiedReqNo] = useState(false);
  const [showReceipt, setShowReceipt] = useState(true);
  const [payBusy, setPayBusy] = useState(false);
  const [payErr, setPayErr] = useState("");
  const [paySuccess, setPaySuccess] = useState("");

  const [msgText, setMsgText] = useState("");
  const [msgBusy, setMsgBusy] = useState(false);
  const [msgErr, setMsgErr] = useState("");

  const stage = getCustomStageProgress(req);
  const { pay } = stage;
  const activeStage = pay.canPayAdvance ? "ADVANCE" : pay.canPayBalance ? "BALANCE" : null;
  const activeAmount = activeStage === "ADVANCE" ? pay.advanceAmount : activeStage === "BALANCE" ? pay.balanceAmount : 0;
  const brief = splitCustomBrief(req.description);
  const refImgs = parseJsonArray(req.referenceImgs);
  const { notes: plainWorkshopNotes, receipt: officialReceipt } = splitAdminNotesAndReceipt(req.adminNotes);
  const paidPercent = pay.total > 0 ? Math.min(100, Math.round((pay.paidSoFar / pay.total) * 100)) : 0;

  function syncUpdate(nextReq) {
    setReq(nextReq);
    if (onUpdated) onUpdated(nextReq);
    router.refresh();
  }

  async function copyRequestNo() {
    if (!req.requestNo) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(req.requestNo);
      } else {
        const ta = document.createElement("textarea");
        ta.value = req.requestNo;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopiedReqNo(true);
      setTimeout(() => setCopiedReqNo(false), 2200);
    } catch {}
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
          activePayMethod === "CARD"
            ? `60% advance (${formatPKR(pay.advanceAmount)}) paid instantly! Our workshop can now start crafting your custom piece. Remaining 40% (${formatPKR(pay.balanceAmount)}) will be payable when ready.`
            : `60% advance reference (${formatPKR(pay.advanceAmount)}) submitted! Workshop fabrication will begin as soon as our team verifies your transfer.`
        );
      } else {
        setPaySuccess(
          activePayMethod === "CARD"
            ? `Remaining 40% balance (${formatPKR(pay.balanceAmount)}) paid instantly! Your custom order is now 100% paid and queued for delivery.`
            : `Remaining 40% balance reference (${formatPKR(pay.balanceAmount)}) submitted! Once verified, your order will be dispatched.`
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

  const advMethod = req.advancePaymentMethod || req.paymentMethod;
  const advRef = req.advancePaymentRef || req.paymentRef;

  return (
    <div className="custom-customer-panel" id={`custom-tracker-${req.requestNo}`}>
      {/* Header Banner */}
      <header className="custom-customer-head">
        <div>
          <div className="custom-admin-ref-row">
            <span className="custom-ref-chip">{req.requestNo}</span>
            <button type="button" className="text-btn no-print" style={{ fontSize: "0.78rem", fontWeight: 600 }} onClick={copyRequestNo}>
              {copiedReqNo ? "Copied ✓" : "Copy Request #"}
            </button>
          </div>
          <h2 style={{ margin: "0.3rem 0 0.2rem", fontSize: "1.42rem" }}>{req.itemType}</h2>
          <div className="muted" style={{ fontSize: "0.86rem" }}>
            {req.name} · Delivery to <strong>{req.city}</strong> · Submitted {fmtDate(req.createdAt)}
          </div>
        </div>
        <div className="custom-customer-head-right">
          <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap", justifyContent: "flex-end" }}>
            <span className={`badge badge-${req.status}`}>{customStatusLabel(req.status)}</span>
            <span className={`badge badge-${req.paymentStatus || "UNPAID"}`}>
              {customPaymentStatusLabel(req.paymentStatus)}
            </span>
          </div>
          {req.quotedPrice ? (
            <strong className="price" style={{ fontSize: "1.12rem" }}>
              Total: {formatPKR(req.quotedPrice)}
            </strong>
          ) : (
            <span className="muted" style={{ fontSize: "0.82rem" }}>Quote in preparation</span>
          )}
        </div>
      </header>

      {/* Live 6-Stage Progress Tracker & Clear Status Guidance Banner */}
      <section className="custom-customer-tracker" aria-label="Live custom order stage progress">
        {!stage.isDeclined && (
          <>
            <div className="custom-progress-meta">
              <span>
                <strong>Stage {stage.stepIndex + 1} of {stage.totalSteps}:</strong>{" "}
                {stage.currentStep?.label}
              </span>
              <span className="num" style={{ fontWeight: 700, color: "var(--brass-dark)" }}>
                {stage.percent}% Complete
              </span>
            </div>
            <div className="custom-progress-track" role="progressbar" aria-valuenow={stage.percent} aria-valuemin={0} aria-valuemax={100}>
              <div className="custom-progress-fill" style={{ width: `${stage.percent}%` }} />
            </div>

            <ol className="custom-stepper is-readonly">
              {CUSTOM_STAGE_STEPS.map((step, idx) => {
                const isDone = idx < stage.stepIndex || req.status === "COMPLETED";
                const isCurrent = idx === stage.stepIndex && req.status !== "COMPLETED";
                return (
                  <li
                    key={step.key}
                    className={`custom-step ${isDone ? "is-done" : ""} ${isCurrent ? "is-current" : ""}`}
                  >
                    <div className="custom-step-card">
                      <span className="custom-step-dot">{isDone ? "✓" : step.stepNo}</span>
                      <span className="custom-step-text">
                        <strong>{step.shortLabel}</strong>
                        <small>{step.customerDesc}</small>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ol>
          </>
        )}

        <div className={`customer-status-banner tone-${stage.customerTone}`}>
          <div className="customer-status-headline">{stage.customerHeadline}</div>
          <p className="customer-status-hint">{stage.customerHint}</p>
        </div>
      </section>

      {/* 60% Mandatory Advance / 40% Final Balance Milestone Summary */}
      {pay.total > 0 && (
        <section className="custom-payment-card" aria-label="60/40 payment milestone progress">
          <div className="custom-progress-meta" style={{ marginBottom: "0.45rem" }}>
            <strong>Payment Progress ({paidPercent}% Paid)</strong>
            <span className="muted" style={{ fontSize: "0.82rem" }}>
              Paid: <strong>{formatPKR(pay.paidSoFar)}</strong> · Remaining: <strong>{formatPKR(pay.remainingDue)}</strong>
            </span>
          </div>
          <div className="custom-progress-track is-payment">
            <div className="custom-progress-fill is-success" style={{ width: `${paidPercent}%` }} />
          </div>

          <div className="custom-milestone-grid">
            <div className="custom-milestone-tile">
              <span className="receipt-section-label">Official Order Total</span>
              <div className="price" style={{ fontSize: "1.15rem" }}>{formatPKR(pay.total)}</div>
              <span className="muted" style={{ fontSize: "0.78rem" }}>
                Includes city shipping ({req.city})
              </span>
            </div>

            <div className={`custom-milestone-tile ${pay.isAdvancePaid ? "is-paid" : pay.canPayAdvance ? "is-due" : ""}`}>
              <span className="receipt-section-label">Stage 1 · 60% Mandatory Advance</span>
              <div className="price" style={{ fontSize: "1.15rem" }}>{formatPKR(pay.advanceAmount)}</div>
              <span
                style={{
                  fontSize: "0.8rem",
                  fontWeight: 700,
                  color: pay.isAdvancePaid ? "var(--success)" : "var(--brass-dark)",
                }}
              >
                {pay.isAdvancePaid
                  ? `✓ Paid & verified${req.advancePaidAt ? ` (${fmtDate(req.advancePaidAt)})` : ""}`
                  : pay.isAdvancePending
                  ? "⏳ Transfer submitted — verifying"
                  : "Required to start crafting"}
              </span>
              {advMethod && (
                <div className="muted" style={{ fontSize: "0.76rem", marginTop: "0.2rem" }}>
                  {paymentLabel(advMethod)}
                  {req.cardLast4 && advMethod === "CARD" ? ` (•••• ${req.cardLast4})` : ""}
                  {advRef ? ` · Ref: ${advRef}` : ""}
                </div>
              )}
            </div>

            <div className={`custom-milestone-tile ${pay.isBalancePaid ? "is-paid" : pay.requiresBalanceNow ? "is-due" : ""}`}>
              <span className="receipt-section-label">Stage 2 · 40% Final Balance</span>
              <div className="price" style={{ fontSize: "1.15rem" }}>{formatPKR(pay.balanceAmount)}</div>
              <span
                style={{
                  fontSize: "0.8rem",
                  fontWeight: 700,
                  color: pay.isBalancePaid ? "var(--success)" : pay.requiresBalanceNow ? "var(--danger)" : "var(--muted)",
                }}
              >
                {pay.isBalancePaid
                  ? `✓ Paid & verified${req.balancePaidAt ? ` (${fmtDate(req.balancePaidAt)})` : ""}`
                  : pay.isBalancePending
                  ? "⏳ Transfer submitted — verifying"
                  : pay.requiresBalanceNow
                  ? "⚡ Product ready — due now"
                  : "Payable when product is ready"}
              </span>
              {req.balancePaymentMethod && (
                <div className="muted" style={{ fontSize: "0.76rem", marginTop: "0.2rem" }}>
                  {paymentLabel(req.balancePaymentMethod)}
                  {req.balancePaymentRef ? ` · Ref: ${req.balancePaymentRef}` : ""}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {pay.isAdvancePending && (
        <div className="demo-box">
          <strong>⏳ 60% Advance Verification Pending:</strong> We received your transfer reference (<code>{advRef}</code>). Our team will approve it shortly and begin workshop production.
        </div>
      )}

      {pay.isBalancePending && (
        <div className="demo-box">
          <strong>⏳ 40% Final Balance Verification Pending:</strong> We received your balance transfer reference (<code>{req.balancePaymentRef}</code>). Once verified, your finished piece will be dispatched.
        </div>
      )}

      {paySuccess && <div className="alert alert-success">{paySuccess}</div>}

      {/* Milestone Payment Form (Prominently placed whenever customer action is needed) */}
      {activeStage && (
        <form
          onSubmit={submitMilestonePayment}
          className="custom-pay-form no-print"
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
                ? `Total quote is ${formatPKR(pay.total)}. Paying the mandatory 60% advance (${formatPKR(pay.advanceAmount)}) confirms your design and starts workshop crafting. Remaining 40% (${formatPKR(pay.balanceAmount)}) is paid once your piece is ready.`
                : `Your 60% advance (${formatPKR(pay.advanceAmount)}) is confirmed. Pay the remaining 40% balance (${formatPKR(pay.balanceAmount)}) to complete your ${formatPKR(pay.total)} order for immediate dispatch.`}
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

      {/* Official Metal Canvas Original Receipt */}
      {officialReceipt && (
        <section className="custom-receipt-section" id={`customer-official-receipt-${req.requestNo}`}>
          <div className="custom-receipt-section-head no-print">
            <div>
              <span className="eyebrow">Official Workshop Document</span>
              <h3 style={{ margin: "0.1rem 0 0", fontSize: "1.02rem" }}>
                Metal Canvas Original Receipt &amp; Cost Breakdown
              </h3>
            </div>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <a
                href={`/api/custom-requests/${encodeURIComponent(req.requestNo)}/pdf${contact ? `?contact=${encodeURIComponent(contact)}` : ""}`}
                className="btn btn-brass btn-sm"
              >
                Download PDF ↓
              </a>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => window.print()}>
                Print Receipt
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowReceipt((v) => !v)}>
                {showReceipt ? "Hide Receipt ↑" : "View Full Receipt ↓"}
              </button>
            </div>
          </div>
          {showReceipt && (
            <CustomReceiptSheet
              request={req}
              receipt={officialReceipt}
              settings={settings}
              brand={brand}
              compact
            />
          )}
        </section>
      )}

      {/* Clean 2-Column Product Brief & Workshop Photos Gallery */}
      <div className="custom-readable-grid no-print">
        <div className="custom-info-card">
          <div className="custom-info-card-title">Your Design Brief &amp; Delivery Details</div>
          <div className="custom-brief-text">{brief.text}</div>

          {brief.referenceLink && (
            <div className="custom-ref-link-row">
              <span className="muted" style={{ fontSize: "0.78rem", fontWeight: 700, textTransform: "uppercase" }}>
                Reference Link:
              </span>{" "}
              <a href={brief.referenceLink} target="_blank" rel="noopener noreferrer" className="link" style={{ wordBreak: "break-all" }}>
                {brief.referenceLink} ↗
              </a>
            </div>
          )}

          {(req.dimensions || req.finish || req.quantity > 1) && (
            <div className="custom-spec-pills">
              {req.dimensions && <span><strong>Dimensions:</strong> {req.dimensions}</span>}
              {req.finish && <span><strong>Finish:</strong> {req.finish}</span>}
              {req.quantity > 1 && <span><strong>Qty:</strong> {req.quantity}</span>}
            </div>
          )}

          {plainWorkshopNotes && !officialReceipt && (
            <div className="alert alert-success" style={{ marginTop: "0.35rem" }}>
              <strong>Workshop Note:</strong> {plainWorkshopNotes}
            </div>
          )}
        </div>

        <div className="custom-info-card">
          <div className="custom-info-card-title">Workshop &amp; Reference Photos</div>

          {req.readyImage && (
            <div className="customer-photo-feature is-ready">
              <div className="customer-photo-label" style={{ color: "var(--success)" }}>
                ✓ Finished Custom Piece — Ready for Inspection
              </div>
              <a href={req.readyImage} target="_blank" rel="noreferrer">
                <img
                  src={optimizeImageUrl(req.readyImage, 800)}
                  alt="Finished custom metalwork ready for delivery"
                  loading="lazy"
                  decoding="async"
                />
              </a>
            </div>
          )}

          {req.proofImage && (
            <div className="customer-photo-feature">
              <div className="customer-photo-label">Digital Workshop Proof / Drawing</div>
              <a href={req.proofImage} target="_blank" rel="noreferrer">
                <img
                  src={optimizeImageUrl(req.proofImage, 800)}
                  alt="Digital workshop proof"
                  loading="lazy"
                  decoding="async"
                />
              </a>
            </div>
          )}

          {refImgs.length > 0 ? (
            <div>
              <div className="muted" style={{ fontSize: "0.78rem", fontWeight: 700, marginBottom: "0.45rem", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Your Uploaded Reference Photos ({refImgs.length})
              </div>
              <div className="custom-photo-grid">
                {refImgs.map((url, idx) => (
                  <a key={url} href={url} target="_blank" rel="noreferrer" className="custom-photo-tile">
                    <img
                      src={optimizeImageUrl(url, 260)}
                      alt={`Uploaded reference ${idx + 1}`}
                      loading="lazy"
                      decoding="async"
                    />
                  </a>
                ))}
              </div>
            </div>
          ) : !req.proofImage && !req.readyImage ? (
            <p className="muted" style={{ margin: 0, fontSize: "0.86rem" }}>
              Workshop proof drawings and finished piece photos will appear here as our craftsmen progress through your order.
            </p>
          ) : null}
        </div>
      </div>

      {/* Built-in On-Website Workshop Message Thread */}
      <section className="custom-chat-box no-print">
        <strong style={{ fontSize: "0.96rem" }}>Workshop Messages ({(req.messages || []).length})</strong>
        {(req.messages || []).length === 0 ? (
          <p className="muted" style={{ margin: "0.4rem 0 0", fontSize: "0.86rem" }}>
            Have a question about sizing, finish, or delivery timing? Send a direct message to our workshop below — replies are also emailed to you.
          </p>
        ) : (
          <div className="msg-thread" style={{ marginTop: "0.65rem" }}>
            {req.messages.map((m) => (
              <div key={m.id} className={`msg-bubble ${m.senderRole === "ADMIN" ? "from-admin" : "from-customer"}`}>
                <div style={{ fontSize: "0.75rem", opacity: 0.78, marginBottom: "0.18rem" }}>
                  <strong>{m.senderName}</strong> ({m.senderRole === "ADMIN" ? "Workshop" : "You"}) ·{" "}
                  {fmtDateTime(m.createdAt)}
                </div>
                <div style={{ whiteSpace: "pre-wrap", fontSize: "0.9rem" }}>{m.body}</div>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={sendMessage} style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "0.75rem" }}>
          <input
            type="text"
            className="input"
            style={{ flex: "1 1 180px", minWidth: 0, height: 42 }}
            placeholder="Write a message to our workshop team…"
            value={msgText}
            onChange={(e) => setMsgText(e.target.value)}
            maxLength={1500}
          />
          <button type="submit" className="btn btn-sm" disabled={msgBusy || !msgText.trim()}>
            {msgBusy ? "Sending…" : "Send Message"}
          </button>
        </form>
        {msgErr && <div className="alert alert-error" style={{ marginTop: "0.5rem" }}>{msgErr}</div>}
      </section>
    </div>
  );
}

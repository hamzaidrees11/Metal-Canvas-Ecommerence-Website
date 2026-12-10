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
import { CUSTOM_STAGE_STEPS, extractPaymentReceiptImages, getCustomStageProgress } from "@/lib/custom-stages";
import { fetchJson } from "@/lib/fetch-safe";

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
  loggedIn = false,
  onUpdated,
}) {
  const router = useRouter();
  const [req, setReq] = useState(initialRequest);
  const defaultCard = savedCards.find((c) => c.isDefault) || savedCards[0] || null;
  const cardEnabled = Boolean(settings?.cardPaymentEnabled);

  // Only the active/pending step is open by default; completed steps show a green tick & stay minimized
  const [manualOpenStep, setManualOpenStep] = useState(null);
  const [chatOpen, setChatOpen] = useState(false);

  const [payMethod, setPayMethod] = useState("BANK");
  const activePayMethod = !cardEnabled && payMethod === "CARD" ? "BANK" : payMethod;
  const [selectedCardId, setSelectedCardId] = useState(defaultCard ? String(defaultCard.id) : "new");
  const [newCard, setNewCard] = useState({ holderName: req.name || "", number: "", expMonth: "", expYear: "", cvv: "" });
  const [saveCard, setSaveCard] = useState(Boolean(loggedIn));
  const [senderBank, setSenderBank] = useState("");
  const [senderName, setSenderName] = useState(req.name || "");
  const [paymentRef, setPaymentRef] = useState("");
  const [receiptImage, setReceiptImage] = useState("");
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [copiedBank, setCopiedBank] = useState(false);
  const [copiedReqNo, setCopiedReqNo] = useState(false);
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
  const { advanceReceiptUrl, balanceReceiptUrl } = extractPaymentReceiptImages(req.messages);

  const pdfDownloadUrl = `/api/custom-requests/${encodeURIComponent(req.requestNo)}/pdf${
    contact ? `?contact=${encodeURIComponent(contact)}` : ""
  }`;
  const currentStepKey = stage.isDeclined ? null : CUSTOM_STAGE_STEPS[stage.stepIndex]?.key || "NEW";
  const openStepKey = manualOpenStep ?? currentStepKey;

  const advMethod = req.advancePaymentMethod || req.paymentMethod;
  const advRef = req.advancePaymentRef || req.paymentRef;

  function syncUpdate(nextReq) {
    setReq(nextReq);
    setManualOpenStep(null); // Automatically open the newly active step and collapse finished ones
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

  async function uploadPaymentReceipt(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingReceipt(true);
    setPayErr("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const { ok, data, error } = await fetchJson("/api/upload/custom", {
        method: "POST",
        body: fd,
        timeoutMs: 30_000,
      });
      if (!ok) {
        setPayErr(error || "Could not upload payment receipt. Please try JPG, PNG, or WebP (max 5 MB).");
      } else {
        setReceiptImage(data.url);
      }
    } finally {
      setUploadingReceipt(false);
      e.target.value = "";
    }
  }

  async function submitMilestonePayment(e) {
    e.preventDefault();
    if (!activeStage || payBusy || uploadingReceipt) return;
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
      if (!receiptImage) {
        setPayErr("Please upload a clear screenshot or photo of your bank payment receipt along with your transfer reference.");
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
          receiptImage: activePayMethod === "BANK" ? receiptImage : "",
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
      setReceiptImage("");
      syncUpdate(data.customRequest);
      if (activeStage === "ADVANCE") {
        setPaySuccess(
          activePayMethod === "CARD"
            ? `60% advance (${formatPKR(pay.advanceAmount)}) paid instantly! Workshop crafting can begin now.`
            : `60% advance reference & receipt (${formatPKR(pay.advanceAmount)}) submitted! Crafting starts once our admin verifies your transfer.`
        );
      } else {
        setPaySuccess(
          activePayMethod === "CARD"
            ? `Remaining 40% balance (${formatPKR(pay.balanceAmount)}) paid! Your order is 100% paid and queued for delivery.`
            : `Remaining 40% balance reference & receipt (${formatPKR(pay.balanceAmount)}) submitted for final verification.`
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
      setReq((prev) => {
        const next = { ...prev, messages: [...(prev.messages || []), data.message] };
        if (onUpdated) onUpdated(next);
        return next;
      });
    } finally {
      setMsgBusy(false);
    }
  }

  function renderPaymentForm() {
    if (!activeStage) return null;
    const bankNoteText = settings.bankNote || "Send via Bank Transfer and enter your transfer details below.";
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
      <form onSubmit={submitMilestonePayment} className="custom-pay-form" id={`custom-pay-form-${req.requestNo}`}>
        <div>
          <span className="eyebrow">
            {activeStage === "ADVANCE" ? "Stage 1 · Mandatory 60% Advance" : "Stage 2 · Remaining 40% Balance"}
          </span>
          <h4 style={{ margin: "0.2rem 0 0", fontSize: "1.08rem" }}>
            {activeStage === "ADVANCE"
              ? `Pay 60% Advance: ${formatPKR(pay.advanceAmount)}`
              : `Pay 40% Balance: ${formatPKR(pay.balanceAmount)}`}
          </h4>
          <p className="muted" style={{ margin: "0.2rem 0 0", fontSize: "0.84rem" }}>
            {activeStage === "ADVANCE"
              ? `Total: ${formatPKR(pay.total)} · Remaining 40% (${formatPKR(pay.balanceAmount)}) is payable once your product is ready.`
              : `60% advance (${formatPKR(pay.advanceAmount)}) already paid · Pay remaining ${formatPKR(pay.balanceAmount)} for delivery.`}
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
                  <label className="checkbox field full">
                    <input type="checkbox" checked={saveCard} onChange={(e) => setSaveCard(e.target.checked)} />
                    <span style={{ fontSize: "0.85rem" }}>Save card for 1-click checkout</span>
                  </label>
                )}
              </div>
            )}
          </div>
        )}

        {activePayMethod === "BANK" && (
          <div className="form-grid">
            <div className="field full pay-transfer-box">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                <strong>Transfer {formatPKR(activeAmount)} ({activeStage === "ADVANCE" ? "60% Advance" : "40% Balance"})</strong>
                {bankAccountOnly && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={copyCustomBankAccount}>
                    {copiedBank ? "Account copied ✓" : "Copy account no."}
                  </button>
                )}
              </div>
              {bankAccountOnly && (
                <div style={{ fontSize: "0.84rem", fontWeight: 700 }}>
                  Account / IBAN: <code style={{ userSelect: "all" }}>{bankAccountOnly}</code>
                </div>
              )}
              <span className="hint" style={{ margin: 0 }}>{bankNoteText}</span>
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
              <input
                className="input"
                required
                maxLength={50}
                placeholder="Name on sending account"
                value={senderName}
                onChange={(e) => setSenderName(sanitizeNameInput(e.target.value))}
              />
            </div>
            <div className="field full">
              <label>Bank Transfer Reference / IBFT / Raast TID *</label>
              <input
                className="input"
                required
                placeholder="e.g. IBFT-84920194"
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
              />
            </div>

            {/* Bank Payment Receipt / Screenshot Upload */}
            <div className="field full">
              <label htmlFor={`pay-receipt-upload-${req.requestNo}`}>
                Upload Bank Payment Receipt / Screenshot * (JPG, PNG, WebP)
              </label>
              <input
                id={`pay-receipt-upload-${req.requestNo}`}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={uploadPaymentReceipt}
                disabled={uploadingReceipt || payBusy}
              />
              {uploadingReceipt && <span className="hint">Uploading payment receipt…</span>}
              {receiptImage ? (
                <div className="payment-receipt-preview">
                  <a href={receiptImage} target="_blank" rel="noreferrer">
                    <img src={optimizeImageUrl(receiptImage, 220)} alt="Uploaded bank transfer receipt" loading="lazy" decoding="async" />
                  </a>
                  <div style={{ display: "grid", gap: "0.25rem", minWidth: 0 }}>
                    <strong style={{ fontSize: "0.84rem", color: "var(--success)" }}>✓ Payment receipt attached</strong>
                    <button
                      type="button"
                      className="text-btn"
                      style={{ justifySelf: "start", color: "var(--danger)", fontSize: "0.8rem" }}
                      onClick={() => setReceiptImage("")}
                    >
                      Remove / upload different receipt
                    </button>
                  </div>
                </div>
              ) : (
                <span className="hint">Attach your bank transfer slip or screenshot so our admin can verify your payment faster.</span>
              )}
            </div>
          </div>
        )}

        {payErr && <div className="alert alert-error">{payErr}</div>}

        <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
          <button type="submit" className="btn btn-brass btn-sm" disabled={payBusy || uploadingReceipt}>
            {payBusy
              ? "Submitting…"
              : activeStage === "ADVANCE"
              ? `Submit 60% Advance (${formatPKR(pay.advanceAmount)})`
              : `Submit 40% Balance (${formatPKR(pay.balanceAmount)})`}
          </button>
          {activeStage === "ADVANCE" && (
            <button type="button" className="btn btn-ghost btn-sm" disabled={payBusy} onClick={declineQuote}>
              Decline / Request Revision
            </button>
          )}
        </div>
      </form>
    );
  }

  function stepSummaryText(stepKey, isDone, isUpcoming) {
    if (isUpcoming) return "Upcoming";
    switch (stepKey) {
      case "NEW":
        return isDone ? `Submitted ${fmtDate(req.createdAt)} · ${req.city}` : "Under workshop review";
      case "QUOTED":
        return pay.total > 0
          ? `Quote: ${formatPKR(pay.total)} (60% Adv: ${formatPKR(pay.advanceAmount)})`
          : "Preparing Official Receipt";
      case "APPROVED":
        return pay.isAdvancePaid
          ? `60% Paid & Verified (${formatPKR(pay.advanceAmount)})`
          : pay.isAdvancePending
          ? "60% Submitted · Verifying"
          : "60% Advance Required";
      case "IN_PRODUCTION":
        return isDone ? "Fabrication completed" : "Cutting, welding & finishing";
      case "READY_FOR_BALANCE":
        return pay.isBalancePaid
          ? `100% Paid (${formatPKR(pay.total)})`
          : pay.isBalancePending
          ? "40% Submitted · Verifying"
          : `40% Balance Due (${formatPKR(pay.balanceAmount)})`;
      case "COMPLETED":
        return `100% Paid · Dispatched to ${req.city}`;
      default:
        return "";
    }
  }

  function renderStepBody(stepKey) {
    if (stepKey === "NEW") {
      return (
        <div className="vstep-content">
          {req.status === "NEW" && (
            <div className={`customer-status-banner tone-${stage.customerTone}`}>
              <div className="customer-status-headline">{stage.customerHeadline}</div>
              <p className="customer-status-hint">{stage.customerHint}</p>
            </div>
          )}
          <div className="custom-brief-text">
            <strong>Design Brief:</strong> {brief.text}
            {brief.referenceLink && (
              <div style={{ marginTop: "0.4rem" }}>
                <strong>Reference Link:</strong>{" "}
                <a href={brief.referenceLink} target="_blank" rel="noopener noreferrer" className="link">
                  {brief.referenceLink} ↗
                </a>
              </div>
            )}
          </div>
          {refImgs.length > 0 && (
            <div className="custom-photo-grid">
              {refImgs.map((url, idx) => (
                <a key={url} href={url} target="_blank" rel="noreferrer" className="custom-photo-tile">
                  <img src={optimizeImageUrl(url, 220)} alt={`Reference ${idx + 1}`} loading="lazy" decoding="async" />
                </a>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (stepKey === "QUOTED") {
      return (
        <div className="vstep-content">
          {req.status === "QUOTED" && (
            <div className={`customer-status-banner tone-${stage.customerTone}`}>
              <div className="customer-status-headline">{stage.customerHeadline}</div>
              <p className="customer-status-hint">{stage.customerHint}</p>
            </div>
          )}
          {pay.total > 0 && (
            <div className="vstep-pdf-bar">
              <div>
                <strong>{officialReceipt ? "Metal Canvas Original Receipt (PDF)" : "Official Order Quote (PDF)"}</strong>
                <div className="muted" style={{ fontSize: "0.82rem" }}>
                  Total: <strong>{formatPKR(pay.total)}</strong> · 60% Advance: <strong>{formatPKR(pay.advanceAmount)}</strong> · 40% Ready: <strong>{formatPKR(pay.balanceAmount)}</strong>
                </div>
              </div>
              <a href={pdfDownloadUrl} className="btn btn-brass btn-sm">
                Download PDF ↓
              </a>
            </div>
          )}
          {req.proofImage && (
            <div className="customer-photo-feature">
              <div className="customer-photo-label">Digital Workshop Proof</div>
              <a href={req.proofImage} target="_blank" rel="noreferrer">
                <img src={optimizeImageUrl(req.proofImage, 700)} alt="Digital workshop proof" loading="lazy" decoding="async" />
              </a>
            </div>
          )}
          {plainWorkshopNotes && (
            <div className="demo-box">
              <strong>Workshop Note:</strong> {plainWorkshopNotes}
            </div>
          )}
          {activeStage === "ADVANCE" && renderPaymentForm()}
        </div>
      );
    }

    if (stepKey === "APPROVED") {
      return (
        <div className="vstep-content">
          {req.status === "APPROVED" && (
            <div className={`customer-status-banner tone-${stage.customerTone}`}>
              <div className="customer-status-headline">{stage.customerHeadline}</div>
              <p className="customer-status-hint">{stage.customerHint}</p>
            </div>
          )}
          <div className="vstep-summary-card">
            <div>
              <strong>60% Mandatory Advance: {formatPKR(pay.advanceAmount)}</strong>
              <div className="muted" style={{ fontSize: "0.82rem" }}>
                {pay.isAdvancePaid ? "✓ Paid & verified by workshop" : pay.isAdvancePending ? "⏳ Submitted — verification pending" : "Required to begin crafting"}
                {advMethod ? ` · ${paymentLabel(advMethod)}` : ""}
                {advRef ? ` · Ref: ${advRef}` : ""}
              </div>
            </div>
            <a href={pdfDownloadUrl} className="btn btn-ghost btn-sm">
              Download PDF ↓
            </a>
          </div>
          {advanceReceiptUrl && (
            <div className="payment-receipt-preview">
              <a href={advanceReceiptUrl} target="_blank" rel="noreferrer">
                <img src={optimizeImageUrl(advanceReceiptUrl, 220)} alt="Uploaded 60% advance receipt" loading="lazy" decoding="async" />
              </a>
              <div>
                <strong style={{ fontSize: "0.84rem" }}>Your Uploaded 60% Payment Receipt</strong>
                <div className="muted" style={{ fontSize: "0.78rem" }}>Click image to view full size ↗</div>
              </div>
            </div>
          )}
          {activeStage === "ADVANCE" && renderPaymentForm()}
        </div>
      );
    }

    if (stepKey === "IN_PRODUCTION") {
      return (
        <div className="vstep-content">
          {req.status === "IN_PRODUCTION" && (
            <div className={`customer-status-banner tone-${stage.customerTone}`}>
              <div className="customer-status-headline">{stage.customerHeadline}</div>
              <p className="customer-status-hint">{stage.customerHint}</p>
            </div>
          )}
          {plainWorkshopNotes && (
            <div className="demo-box">
              <strong>Workshop Update:</strong> {plainWorkshopNotes}
            </div>
          )}
          {req.proofImage && (
            <div className="customer-photo-feature">
              <div className="customer-photo-label">Workshop Proof / Design</div>
              <a href={req.proofImage} target="_blank" rel="noreferrer">
                <img src={optimizeImageUrl(req.proofImage, 700)} alt="Workshop proof" loading="lazy" decoding="async" />
              </a>
            </div>
          )}
          <div className="vstep-summary-card">
            <span className="muted" style={{ fontSize: "0.84rem" }}>
              60% Paid ({formatPKR(pay.advanceAmount)}) · Remaining 40% ({formatPKR(pay.balanceAmount)}) due when ready.
            </span>
            <a href={pdfDownloadUrl} className="btn btn-ghost btn-sm">
              Download PDF ↓
            </a>
          </div>
        </div>
      );
    }

    if (stepKey === "READY_FOR_BALANCE") {
      return (
        <div className="vstep-content">
          {req.status === "READY_FOR_BALANCE" && (
            <div className={`customer-status-banner tone-${stage.customerTone}`}>
              <div className="customer-status-headline">{stage.customerHeadline}</div>
              <p className="customer-status-hint">{stage.customerHint}</p>
            </div>
          )}
          {req.readyImage && (
            <div className="customer-photo-feature is-ready">
              <div className="customer-photo-label" style={{ color: "var(--success)" }}>
                ✓ Finished Product Photo — Ready for Inspection
              </div>
              <a href={req.readyImage} target="_blank" rel="noreferrer">
                <img src={optimizeImageUrl(req.readyImage, 760)} alt="Finished custom metalwork ready for delivery" loading="lazy" decoding="async" />
              </a>
            </div>
          )}
          <div className="vstep-summary-card">
            <div>
              <strong>40% Final Balance: {formatPKR(pay.balanceAmount)}</strong>
              <div className="muted" style={{ fontSize: "0.82rem" }}>
                {pay.isBalancePaid
                  ? "✓ 100% Paid & verified"
                  : pay.isBalancePending
                  ? `⏳ Transfer submitted (${req.balancePaymentRef || "verifying"})`
                  : "Pay remaining 40% balance to dispatch your order"}
              </div>
            </div>
            <a href={pdfDownloadUrl} className="btn btn-ghost btn-sm">
              Download PDF ↓
            </a>
          </div>
          {balanceReceiptUrl && (
            <div className="payment-receipt-preview">
              <a href={balanceReceiptUrl} target="_blank" rel="noreferrer">
                <img src={optimizeImageUrl(balanceReceiptUrl, 220)} alt="Uploaded 40% balance receipt" loading="lazy" decoding="async" />
              </a>
              <div>
                <strong style={{ fontSize: "0.84rem" }}>Your Uploaded 40% Balance Receipt</strong>
                <div className="muted" style={{ fontSize: "0.78rem" }}>Click image to view full size ↗</div>
              </div>
            </div>
          )}
          {activeStage === "BALANCE" && renderPaymentForm()}
        </div>
      );
    }

    if (stepKey === "COMPLETED") {
      return (
        <div className="vstep-content">
          <div className="customer-status-banner tone-success">
            <div className="customer-status-headline">{stage.customerHeadline}</div>
            <p className="customer-status-hint">{stage.customerHint}</p>
          </div>
          {req.readyImage && (
            <div className="customer-photo-feature is-ready">
              <div className="customer-photo-label" style={{ color: "var(--success)" }}>Finished Custom Piece</div>
              <a href={req.readyImage} target="_blank" rel="noreferrer">
                <img src={optimizeImageUrl(req.readyImage, 760)} alt="Completed custom metalwork" loading="lazy" decoding="async" />
              </a>
            </div>
          )}
          <div className="vstep-pdf-bar">
            <div>
              <strong>Final Paid Receipt (100% Paid · {formatPKR(pay.total)})</strong>
              <div className="muted" style={{ fontSize: "0.82rem" }}>Download your official Metal Canvas PDF receipt anytime.</div>
            </div>
            <a href={pdfDownloadUrl} className="btn btn-brass btn-sm">
              Download PDF ↓
            </a>
          </div>
        </div>
      );
    }

    return null;
  }

  return (
    <div className="custom-customer-panel" id={`custom-tracker-${req.requestNo}`}>
      {/* Compact Header with 1-Click PDF Download (No Inline PDF Sheet Below) */}
      <header className="custom-customer-head">
        <div style={{ minWidth: 0 }}>
          <div className="custom-admin-ref-row">
            <span className="custom-ref-chip">{req.requestNo}</span>
            <button type="button" className="text-btn" style={{ fontSize: "0.78rem", fontWeight: 600 }} onClick={copyRequestNo}>
              {copiedReqNo ? "Copied ✓" : "Copy Request #"}
            </button>
          </div>
          <h2 style={{ margin: "0.3rem 0 0.15rem", fontSize: "1.32rem" }}>{req.itemType}</h2>
          <div className="muted" style={{ fontSize: "0.84rem" }}>
            {req.name} · {req.city} · {fmtDate(req.createdAt)}
          </div>
        </div>
        <div className="custom-customer-head-right">
          <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap", alignItems: "center" }}>
            <span className={`badge badge-${req.status}`}>{customStatusLabel(req.status)}</span>
            <span className={`badge badge-${req.paymentStatus || "UNPAID"}`}>
              {customPaymentStatusLabel(req.paymentStatus)}
            </span>
          </div>
          <div style={{ display: "flex", gap: "0.55rem", alignItems: "center", flexWrap: "wrap" }}>
            {pay.total > 0 && <strong className="price">{formatPKR(pay.total)}</strong>}
            <a href={pdfDownloadUrl} className="btn btn-brass btn-sm" id={`customer-download-pdf-${req.requestNo}`}>
              Download PDF ↓
            </a>
          </div>
        </div>
      </header>

      {/* Compact Overall Progress Bar */}
      {!stage.isDeclined && (
        <div style={{ display: "grid", gap: "0.4rem" }}>
          <div className="custom-progress-meta" style={{ fontSize: "0.84rem" }}>
            <span>
              <strong>Step {stage.stepIndex + 1} of {stage.totalSteps}:</strong> {stage.currentStep?.label}
            </span>
            <span className="num" style={{ fontWeight: 700, color: "var(--brass-dark)" }}>
              {stage.percent}%
            </span>
          </div>
          <div className="custom-progress-track" role="progressbar" aria-valuenow={stage.percent} aria-valuemin={0} aria-valuemax={100}>
            <div className="custom-progress-fill" style={{ width: `${stage.percent}%` }} />
          </div>
        </div>
      )}

      {paySuccess && <div className="alert alert-success">{paySuccess}</div>}

      {/* Unified Vertical Step Accordion: Completed = Green Tick (Minimized), Active = Open, Upcoming = Minimized */}
      {stage.isDeclined ? (
        <div className="customer-status-banner tone-danger">
          <div className="customer-status-headline">{stage.customerHeadline}</div>
          <p className="customer-status-hint">{stage.customerHint}</p>
        </div>
      ) : (
        <ol className="vertical-stage-list" aria-label="Custom order steps">
          {CUSTOM_STAGE_STEPS.map((step, idx) => {
            const isDone = idx < stage.stepIndex || (req.status === "COMPLETED" && idx === stage.stepIndex);
            const isCurrent = idx === stage.stepIndex;
            const isUpcoming = idx > stage.stepIndex;
            const isOpen = openStepKey === step.key;
            const summary = stepSummaryText(step.key, isDone, isUpcoming);

            return (
              <li
                key={step.key}
                className={`vstep-item ${isDone ? "is-done" : ""} ${isCurrent ? "is-current" : ""} ${
                  isUpcoming ? "is-upcoming" : ""
                } ${isOpen ? "is-open" : ""}`}
              >
                <button
                  type="button"
                  className="vstep-trigger"
                  aria-expanded={isOpen}
                  disabled={isUpcoming}
                  onClick={() => {
                    if (isUpcoming) return;
                    setManualOpenStep(isOpen ? (isCurrent ? "__closed__" : currentStepKey) : step.key);
                  }}
                >
                  <span className="vstep-circle" aria-hidden="true">
                    {isDone ? "✓" : step.stepNo}
                  </span>
                  <span className="vstep-head-text">
                    <span className="vstep-title-row">
                      <strong>{step.label}</strong>
                      {isCurrent && req.status !== "COMPLETED" && <span className="vstep-pill">Active</span>}
                      {isDone && <span className="vstep-done-tag">Completed</span>}
                    </span>
                    <small>{summary}</small>
                  </span>
                  {!isUpcoming && (
                    <span className="vstep-caret" aria-hidden="true">
                      {isOpen ? "Hide ↑" : "View ↓"}
                    </span>
                  )}
                </button>

                {isOpen && !isUpcoming && <div className="vstep-panel">{renderStepBody(step.key)}</div>}
              </li>
            );
          })}
        </ol>
      )}

      {/* Compact Minimized Workshop Messages Bar */}
      <section className="custom-chat-box">
        <div className="custom-chat-head">
          <strong style={{ fontSize: "0.9rem" }}>Workshop Messages ({(req.messages || []).length})</strong>
          <button
            type="button"
            className="text-btn"
            style={{ fontSize: "0.82rem", fontWeight: 700 }}
            onClick={() => setChatOpen((v) => !v)}
          >
            {chatOpen ? "Hide Messages ↑" : "Message Workshop ↓"}
          </button>
        </div>

        {chatOpen && (
          <div style={{ display: "grid", gap: "0.65rem", marginTop: "0.65rem" }}>
            {(req.messages || []).length === 0 ? (
              <p className="muted" style={{ margin: 0, fontSize: "0.84rem" }}>
                Have a question about sizing, finish, or delivery? Write to our workshop team here.
              </p>
            ) : (
              <div className="msg-thread">
                {req.messages.map((m) => (
                  <div key={m.id} className={`msg-bubble ${m.senderRole === "ADMIN" ? "from-admin" : "from-customer"}`}>
                    <div style={{ fontSize: "0.74rem", opacity: 0.78, marginBottom: "0.18rem" }}>
                      <strong>{m.senderName}</strong> ({m.senderRole === "ADMIN" ? "Workshop" : "You"}) ·{" "}
                      {fmtDateTime(m.createdAt)}
                    </div>
                    <div style={{ whiteSpace: "pre-wrap", fontSize: "0.88rem" }}>{m.body}</div>
                    {m.attachmentUrl && (
                      <a href={m.attachmentUrl} target="_blank" rel="noreferrer" style={{ display: "inline-block", marginTop: "0.4rem" }}>
                        <img
                          src={optimizeImageUrl(m.attachmentUrl, 220)}
                          alt="Attached receipt"
                          loading="lazy"
                          decoding="async"
                          style={{ width: 96, height: 96, objectFit: "cover", borderRadius: 6, border: "1px solid var(--line)" }}
                        />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={sendMessage} style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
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
            {msgErr && <div className="alert alert-error">{msgErr}</div>}
          </div>
        )}
      </section>
    </div>
  );
}

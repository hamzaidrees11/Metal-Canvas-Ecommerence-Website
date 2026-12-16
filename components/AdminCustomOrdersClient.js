"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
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
import {
  WORKSHOP_QUICK_PRESETS,
  calculateCustomReceiptTotals,
  createDefaultCustomReceipt,
  getCustomOrderSource,
  orderSourceLabel,
  sanitizeCustomReceipt,
  splitAdminNotesAndReceipt,
} from "@/lib/custom-receipt";
import { CUSTOM_STAGE_STEPS, extractPaymentReceiptImages, getCustomStageProgress } from "@/lib/custom-stages";
import { parseBankPaymentRef } from "@/lib/payment-validation";
import { fetchJson } from "@/lib/fetch-safe";
import AdminExternalOrderCreator from "./AdminExternalOrderCreator";
import AdminCustomShowcaseManager from "./AdminCustomShowcaseManager";

function uid(prefix = "row") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function fmtDateTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-PK", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function CustomRequestCard({ req: initialReq, onPromoteToShowcase }) {
  const router = useRouter();
  const [req, setReq] = useState(initialReq);
  const initialParsed = splitAdminNotesAndReceipt(initialReq.adminNotes);
  const initialReceipt =
    initialParsed.receipt ||
    createDefaultCustomReceipt({
      requestNo: initialReq.requestNo,
      city: initialReq.city,
    });

  const [status, setStatus] = useState(initialReq.status);
  const [quotedPrice, setQuotedPrice] = useState(initialReq.quotedPrice ?? "");
  const [adminNotes, setAdminNotes] = useState(initialParsed.notes || "");
  const [proofImage, setProofImage] = useState(initialReq.proofImage || "");
  const [readyImage, setReadyImage] = useState(initialReq.readyImage || "");
  const [paymentStatus, setPaymentStatus] = useState(initialReq.paymentStatus || "UNPAID");

  // Collapsible workspace sections so Admin reads clearly without clutter
  const [receiptOpen, setReceiptOpen] = useState(initialReq.status === "NEW");
  const [manualStageOpen, setManualStageOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState((initialReq.messages || []).length > 0);

  const [hasSavedReceipt, setHasSavedReceipt] = useState(Boolean(initialParsed.receipt));
  const [receipt, setReceipt] = useState(initialReceipt);
  const [newSectionTitle, setNewSectionTitle] = useState("");
  const [savingReceipt, setSavingReceipt] = useState(false);
  const [receiptSavedMsg, setReceiptSavedMsg] = useState("");

  const [uploadingKey, setUploadingKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [quickBusy, setQuickBusy] = useState("");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const [messages, setMessages] = useState(initialReq.messages || []);
  const [msgText, setMsgText] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);

  const refImgs = parseJsonArray(req.referenceImgs);
  const brief = splitCustomBrief(req.description);
  const hasLegacySpecs = Boolean(req.dimensions || req.finish || req.budget || (req.quantity && req.quantity > 1));
  const receiptTotals = calculateCustomReceiptTotals(receipt);
  const liveQuoteNum = quotedPrice === "" ? 0 : Math.max(0, Math.round(Number(quotedPrice) || 0));
  const split = computeCustomPaymentSplit(liveQuoteNum);

  const stage = getCustomStageProgress({
    ...req,
    status,
    paymentStatus,
    quotedPrice: liveQuoteNum || req.quotedPrice || 0,
  });

  function updateSectionTitle(secIdx, title) {
    setReceipt((prev) => ({
      ...prev,
      sections: prev.sections.map((s, idx) => (idx === secIdx ? { ...s, title } : s)),
    }));
  }

  function addItemToSection(secIdx, preset = null) {
    setReceipt((prev) => ({
      ...prev,
      sections: prev.sections.map((s, idx) =>
        idx === secIdx
          ? {
              ...s,
              items: [
                ...s.items,
                preset
                  ? { id: uid("item"), name: preset.name, unit: preset.unit || "", qty: preset.qty ?? 1, unitPrice: preset.unitPrice ?? 0 }
                  : { id: uid("item"), name: "", unit: "pcs", qty: 1, unitPrice: 0 },
              ],
            }
          : s
      ),
    }));
    setReceiptSavedMsg("");
  }

  function updateItem(secIdx, itemIdx, field, val) {
    setReceipt((prev) => ({
      ...prev,
      sections: prev.sections.map((s, idx) =>
        idx === secIdx
          ? {
              ...s,
              items: s.items.map((it, j) => (j === itemIdx ? { ...it, [field]: val } : it)),
            }
          : s
      ),
    }));
    setReceiptSavedMsg("");
  }

  function removeItem(secIdx, itemIdx) {
    setReceipt((prev) => ({
      ...prev,
      sections: prev.sections.map((s, idx) =>
        idx === secIdx ? { ...s, items: s.items.filter((_, j) => j !== itemIdx) } : s
      ),
    }));
    setReceiptSavedMsg("");
  }

  function addCustomSection() {
    const clean = newSectionTitle.trim();
    const title = clean || `Custom Expenses ${receipt.sections.length + 1}`;
    setReceipt((prev) => ({
      ...prev,
      sections: [
        ...prev.sections,
        {
          id: uid("sec"),
          title,
          items: [{ id: uid("item"), name: "", unit: "job", qty: 1, unitPrice: 0 }],
        },
      ],
    }));
    setNewSectionTitle("");
    setReceiptSavedMsg("");
  }

  function removeSection(secIdx) {
    if (receipt.sections.length <= 1) return;
    setReceipt((prev) => ({
      ...prev,
      sections: prev.sections.filter((_, idx) => idx !== secIdx),
    }));
    setReceiptSavedMsg("");
  }

  async function uploadAsset(e, kind) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingKey(kind);
    setError("");
    setFeedback("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const { ok, data, error: reqErr } = await fetchJson("/api/upload", {
        method: "POST",
        body: fd,
        timeoutMs: 30_000,
      });
      if (!ok) {
        setError(reqErr || "Upload failed.");
      } else if (kind === "proof") {
        setProofImage(data.url);
        setFeedback("Digital proof uploaded — click Save Stage & Email Customer to send it.");
      } else {
        setReadyImage(data.url);
        setFeedback("Finished product photo uploaded — click Save Stage or Mark Product Ready to send it.");
      }
    } finally {
      setUploadingKey("");
      e.target.value = "";
    }
  }

  async function runQuickTransition(action) {
    if (!action || quickBusy || saving || savingReceipt) return;
    setError("");
    setFeedback("");

    if (action.actionType === "OPEN_RECEIPT") {
      setReceiptOpen(true);
      const el = document.getElementById(`receipt-editor-${req.id}`);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
      return;
    }

    setQuickBusy(action.id);
    const { ok, data, error: reqErr } = await fetchJson(`/api/custom-requests/${req.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        status: action.nextStatus,
        paymentStatus: action.nextPaymentStatus,
        quotedPrice: quotedPrice === "" ? req.quotedPrice : Number(quotedPrice),
        adminNotes,
        proofImage,
        readyImage,
      }),
    });
    setQuickBusy("");
    if (!ok) {
      setError(reqErr || "Could not update order stage.");
      return;
    }
    const updated = data?.request || { ...req, status: action.nextStatus, paymentStatus: action.nextPaymentStatus };
    setReq(updated);
    setStatus(updated.status);
    setPaymentStatus(updated.paymentStatus);
    setFeedback(`✓ Stage updated to "${customStatusLabel(updated.status)}" (${customPaymentStatusLabel(updated.paymentStatus)}) & emailed ${req.email}.`);
    router.refresh();
  }

  async function saveAndSendReceipt() {
    if (savingReceipt || saving) return;
    setError("");
    setFeedback("");
    setReceiptSavedMsg("");
    const cleaned = sanitizeCustomReceipt(receipt, {
      requestNo: req.requestNo,
      fallbackCity: req.city,
      dropEmptyRows: true,
    });
    const totals = calculateCustomReceiptTotals(cleaned);
    if (!cleaned || totals.grandTotal <= 0) {
      return setError("Add at least one item quantity & price (or city shipping cost) so the Official Receipt total is greater than Rs 0.");
    }

    setSavingReceipt(true);
    const nextStatus = status === "NEW" ? "QUOTED" : status;
    const { ok, data, error: reqErr } = await fetchJson(`/api/custom-requests/${req.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        status: nextStatus,
        paymentStatus,
        adminNotes,
        proofImage,
        readyImage,
        receipt: cleaned,
        sendReceiptEmail: true,
      }),
    });
    setSavingReceipt(false);
    if (!ok) return setError(reqErr || "Could not save and send Official Receipt.");
    if (data?.request) setReq(data.request);
    setStatus(nextStatus);
    setQuotedPrice(String(totals.grandTotal));
    setHasSavedReceipt(true);
    setReceiptSavedMsg(
      req.email
        ? `✓ Official Metal Canvas Receipt (${formatPKR(totals.grandTotal)}) saved & emailed to ${req.email}!`
        : `✓ Official Metal Canvas Receipt (${formatPKR(totals.grandTotal)}) saved! Click Download PDF to send on ${orderSourceLabel(orderSource)}.`
    );
    router.refresh();
  }

  async function saveStatus(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback("");
    setError("");
    const { ok, data, error: reqErr } = await fetchJson(`/api/custom-requests/${req.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        status,
        quotedPrice: quotedPrice === "" ? null : Number(quotedPrice),
        adminNotes,
        proofImage,
        readyImage,
        paymentStatus,
      }),
    });
    setSaving(false);
    if (!ok) return setError(reqErr || "Could not update.");
    if (data?.request) setReq(data.request);
    setFeedback(
      req.email
        ? `✓ Saved "${customStatusLabel(status)}" (${customPaymentStatusLabel(paymentStatus)}) & emailed customer.`
        : `✓ Saved "${customStatusLabel(status)}" (${customPaymentStatusLabel(paymentStatus)}).`
    );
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

  const advMethod = req.advancePaymentMethod || req.paymentMethod;
  const advParsed = parseBankPaymentRef(req.advancePaymentRef || req.paymentRef);
  const balParsed = parseBankPaymentRef(req.balancePaymentRef);
  const msgReceipts = extractPaymentReceiptImages(messages);
  const advanceReceiptUrl = msgReceipts.advanceReceiptUrl || advParsed.receiptUrl;
  const balanceReceiptUrl = msgReceipts.balanceReceiptUrl || balParsed.receiptUrl;
  const advRef = advParsed.summary;
  const balRef = balParsed.summary;
  const orderSource = getCustomOrderSource(req);
  const deliveryAddress = String(receipt?.deliveryAddress || "").trim();

  return (
    <article
      className={`custom-admin-card ${stage.adminAttention ? "needs-attention" : ""}`}
      id={`admin-custom-${req.requestNo}`}
    >
      {/* Top Header Strip */}
      <header className="custom-admin-head">
        <div className="custom-admin-title-block">
          <div className="custom-admin-ref-row">
            <span className="custom-ref-chip">{req.requestNo}</span>
            {orderSource !== "WEBSITE" && (
              <span className="badge badge-source-external">{orderSourceLabel(orderSource)} Order</span>
            )}
            <span className={`badge badge-${status}`}>{customStatusLabel(status)}</span>
            <span className={`badge badge-${paymentStatus || "UNPAID"}`}>
              {customPaymentStatusLabel(paymentStatus)}
            </span>
          </div>
          <h2 className="custom-admin-title">{req.itemType}</h2>
          <div className="custom-admin-submeta">
            <span>{req.name}</span>
            <span>·</span>
            <span>{req.city}</span>
            <span>·</span>
            <span>Submitted {fmtDateTime(req.createdAt)}</span>
          </div>
        </div>

        <div className="custom-admin-head-right">
          <div className="custom-admin-quote-pill">
            <span className="muted">Order Total</span>
            <strong className="price">{liveQuoteNum > 0 ? formatPKR(liveQuoteNum) : "Not quoted yet"}</strong>
          </div>
          <div className="row-actions" style={{ flexWrap: "wrap" }}>
            <a
              href={`/api/custom-requests/${req.id}/pdf`}
              className="btn btn-brass btn-sm"
              id={`download-receipt-pdf-${req.id}`}
            >
              Download PDF ↓
            </a>
            {hasSavedReceipt && (
              <Link
                href={`/admin/custom-orders/${req.id}/receipt`}
                target="_blank"
                className="btn btn-ghost btn-sm"
                id={`open-receipt-${req.id}`}
              >
                Original Receipt ↗
              </Link>
            )}
            <a
              href={`/track?orderNo=${encodeURIComponent(req.requestNo)}`}
              target="_blank"
              rel="noreferrer"
              className="btn btn-ghost btn-sm"
            >
              Customer Track View ↗
            </a>
            {onPromoteToShowcase && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  const imgs = [];
                  if (readyImage) imgs.push(readyImage);
                  for (const u of refImgs) {
                    if (!imgs.includes(u)) imgs.push(u);
                  }
                  onPromoteToShowcase({
                    title: req.itemType,
                    details: brief.text || req.itemType,
                    images: imgs.slice(0, 4),
                    dimensions: req.dimensions || "",
                    material: req.material || "",
                    finish: req.finish || "",
                    city: req.city || "",
                    price: liveQuoteNum > 0 ? liveQuoteNum : "",
                  });
                }}
              >
                + Add to Showcase ★
              </button>
            )}
            <button type="button" className="btn btn-danger btn-sm" onClick={remove}>
              Delete
            </button>
          </div>
        </div>
      </header>

      <div className="custom-admin-body">
        {/* Band 1: Visual 6-Stage Pipeline & 1-Click Approval Control */}
        <section className="custom-stage-panel" aria-label="Order stage progress and approval">
          <div className="custom-stage-panel-head">
            <div>
              <span className="eyebrow">
                {stage.isDeclined
                  ? "Order Closed / Declined"
                  : `Order Stage · Step ${stage.stepIndex + 1} of ${stage.totalSteps} (${stage.percent}%)`}
              </span>
            </div>
            <button
              type="button"
              className="text-btn"
              style={{ fontSize: "0.82rem", fontWeight: 700 }}
              onClick={() => setManualStageOpen((v) => !v)}
            >
              {manualStageOpen ? "Hide Manual Stage / Photo Controls ↑" : "Change Stage / Upload Proof & Finished Photos ↓"}
            </button>
          </div>

          {/* 6-Stage Interactive Stepper */}
          {!stage.isDeclined && (
            <ol className="custom-stepper" aria-label="Custom order workflow stages">
              {CUSTOM_STAGE_STEPS.map((step, idx) => {
                const isDone = idx < stage.stepIndex || status === "COMPLETED";
                const isCurrent = idx === stage.stepIndex && status !== "COMPLETED";
                return (
                  <li
                    key={step.key}
                    className={`custom-step ${isDone ? "is-done" : ""} ${isCurrent ? "is-current" : ""}`}
                  >
                    <button
                      type="button"
                      className="custom-step-btn"
                      title={`Select stage: ${step.label}`}
                      onClick={() => {
                        setStatus(step.key);
                        setManualStageOpen(true);
                      }}
                    >
                      <span className="custom-step-dot">{isDone ? "✓" : step.stepNo}</span>
                      <span className="custom-step-text">
                        <strong>{step.adminLabel}</strong>
                        <small>{step.customerDesc}</small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}

          {/* Contextual 1-Click Approval & Next Step Banner */}
          <div className={`stage-action-bar ${stage.adminAttention ? "is-attention" : ""}`}>
            <div className="stage-action-copy">
              <div className="stage-action-summary">{stage.adminSummary}</div>
              {stage.pay.isAdvancePending && (advRef || advanceReceiptUrl) && (
                <div className="stage-tid-pill">
                  <div>
                    <strong>60% Bank Payment to Verify:</strong> {paymentLabel(advMethod)}
                    {advRef ? ` · ${advRef}` : ""} · <strong>{formatPKR(stage.pay.advanceAmount)}</strong>
                  </div>
                  {advanceReceiptUrl && (
                    <a href={advanceReceiptUrl} target="_blank" rel="noreferrer" className="link" style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", marginTop: "0.35rem", fontSize: "0.82rem" }}>
                      <img src={optimizeImageUrl(advanceReceiptUrl, 120)} alt="60% payment receipt" style={{ width: 42, height: 42, objectFit: "cover", borderRadius: 4, border: "1px solid var(--line)" }} />
                      <span>View Uploaded 60% Bank Receipt ↗</span>
                    </a>
                  )}
                </div>
              )}
              {stage.pay.isBalancePending && (balRef || balanceReceiptUrl) && (
                <div className="stage-tid-pill">
                  <div>
                    <strong>40% Balance Payment to Verify:</strong> {paymentLabel(req.balancePaymentMethod)}
                    {balRef ? ` · ${balRef}` : ""} · <strong>{formatPKR(stage.pay.balanceAmount)}</strong>
                  </div>
                  {balanceReceiptUrl && (
                    <a href={balanceReceiptUrl} target="_blank" rel="noreferrer" className="link" style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", marginTop: "0.35rem", fontSize: "0.82rem" }}>
                      <img src={optimizeImageUrl(balanceReceiptUrl, 120)} alt="40% payment receipt" style={{ width: 42, height: 42, objectFit: "cover", borderRadius: 4, border: "1px solid var(--line)" }} />
                      <span>View Uploaded 40% Bank Receipt ↗</span>
                    </a>
                  )}
                </div>
              )}
            </div>

            <div className="stage-action-buttons">
              {stage.adminPrimaryAction && (
                <button
                  type="button"
                  id={`admin-quick-action-${req.id}`}
                  className={`btn btn-sm ${stage.adminPrimaryAction.tone === "brass" ? "btn-brass" : "btn-ghost"}`}
                  disabled={Boolean(quickBusy) || saving || savingReceipt}
                  onClick={() => runQuickTransition(stage.adminPrimaryAction)}
                >
                  {quickBusy === stage.adminPrimaryAction.id ? "Updating…" : stage.adminPrimaryAction.label}
                </button>
              )}
              {stage.adminSecondaryAction && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={Boolean(quickBusy) || saving || savingReceipt}
                  onClick={() => runQuickTransition(stage.adminSecondaryAction)}
                >
                  {quickBusy === stage.adminSecondaryAction.id ? "Updating…" : stage.adminSecondaryAction.label}
                </button>
              )}
              {!stage.isDeclined && status !== "COMPLETED" && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ color: "var(--danger)" }}
                  disabled={Boolean(quickBusy) || saving || savingReceipt}
                  onClick={() => {
                    if (confirm(`Decline / close custom request ${req.requestNo}?`)) {
                      runQuickTransition({
                        id: "decline",
                        label: "Decline",
                        nextStatus: "DECLINED",
                        nextPaymentStatus: paymentStatus,
                      });
                    }
                  }}
                >
                  Decline
                </button>
              )}
            </div>
          </div>

          {feedback && (
            <div className="alert alert-success" role="status" style={{ marginTop: "0.65rem" }}>
              {feedback}
            </div>
          )}
          {error && (
            <div className="alert alert-error" role="alert" style={{ marginTop: "0.65rem" }}>
              {error}
            </div>
          )}

          {/* Clean Labeled Manual Stage, Payment & Proof/Finished Photo Panel */}
          {manualStageOpen && (
            <form onSubmit={saveStatus} className="manual-stage-form" id={`manual-stage-form-${req.id}`}>
              <div className="manual-stage-grid">
                <div className="field">
                  <label htmlFor={`st-stage-${req.id}`}>Order Stage</label>
                  <select
                    id={`st-stage-${req.id}`}
                    className="select"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    {CUSTOM_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {customStatusLabel(s)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor={`st-pay-${req.id}`}>Payment Verification Status</label>
                  <select
                    id={`st-pay-${req.id}`}
                    className="select"
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value)}
                  >
                    {CUSTOM_PAYMENT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {customPaymentStatusLabel(s)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor={`st-quote-${req.id}`}>Total Quoted Price (PKR)</label>
                  <input
                    id={`st-quote-${req.id}`}
                    type="number"
                    min="0"
                    className="input"
                    placeholder="Auto-filled from Receipt"
                    value={quotedPrice}
                    onChange={(e) => setQuotedPrice(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor={`st-note-${req.id}`}>Workshop Note (Emailed to Customer)</label>
                  <input
                    id={`st-note-${req.id}`}
                    type="text"
                    className="input"
                    placeholder="e.g. Cutting started today, ready in 4 days…"
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                  />
                </div>
              </div>

              {split.total > 0 && (
                <div className="muted" style={{ fontSize: "0.82rem" }}>
                  <strong>60/40 Policy Gate:</strong> Mandatory 60% Advance = <strong>{formatPKR(split.advanceAmount)}</strong> (must be verified before <em>In Production</em>) · Remaining 40% Balance = <strong>{formatPKR(split.balanceAmount)}</strong> (must be <em>100% Paid</em> before <em>Completed &amp; Dispatched</em>).
                </div>
              )}

              {/* Proof & Finished Photo Uploaders with Live Thumbnails */}
              <div className="workshop-photos-grid">
                <div className="workshop-photo-box">
                  <div className="workshop-photo-head">
                    <strong>Digital Proof / Workshop Drawing</strong>
                    <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer" }}>
                      {uploadingKey === "proof" ? "Uploading…" : proofImage ? "Replace Photo" : "+ Upload Proof"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => uploadAsset(e, "proof")}
                        style={{ display: "none" }}
                        disabled={Boolean(uploadingKey)}
                      />
                    </label>
                  </div>
                  {proofImage ? (
                    <a href={proofImage} target="_blank" rel="noreferrer" className="workshop-photo-thumb">
                      <img src={optimizeImageUrl(proofImage, 320)} alt="Digital proof preview" loading="lazy" decoding="async" />
                      <span>Open full proof ↗</span>
                    </a>
                  ) : (
                    <span className="muted" style={{ fontSize: "0.8rem" }}>
                      Optional drawing / 3D mockup sent with the quote.
                    </span>
                  )}
                </div>

                <div className="workshop-photo-box">
                  <div className="workshop-photo-head">
                    <strong>Finished Product Photo (Before 40% Balance)</strong>
                    <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer" }}>
                      {uploadingKey === "ready" ? "Uploading…" : readyImage ? "Replace Photo" : "+ Upload Finished"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => uploadAsset(e, "ready")}
                        style={{ display: "none" }}
                        disabled={Boolean(uploadingKey)}
                      />
                    </label>
                  </div>
                  {readyImage ? (
                    <a href={readyImage} target="_blank" rel="noreferrer" className="workshop-photo-thumb">
                      <img src={optimizeImageUrl(readyImage, 320)} alt="Finished piece preview" loading="lazy" decoding="async" />
                      <span>Open finished photo ↗</span>
                    </a>
                  ) : (
                    <span className="muted" style={{ fontSize: "0.8rem" }}>
                      Upload when crafting completes so customer inspects before paying 40%.
                    </span>
                  )}
                </div>
              </div>

              <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center" }}>
                <button type="submit" className="btn btn-brass btn-sm" disabled={saving || Boolean(uploadingKey)}>
                  {saving ? "Saving…" : "Save Stage & Email Customer"}
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setManualStageOpen(false)}>
                  Close
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Band 2: Clean 2-Column Readable Info Grid (Customer & Payments | Design Brief & Photos) */}
        <div className="custom-readable-grid">
          <div className="custom-info-card">
            <div className="custom-info-card-title">Customer &amp; Payment Summary</div>
            <dl className="custom-kv-list">
              <div>
                <dt>Customer</dt>
                <dd><strong>{req.name}</strong></dd>
              </div>
              <div>
                <dt>Mobile</dt>
                <dd>{req.phone}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd style={{ wordBreak: "break-word" }}>
                  {req.email || <span className="muted">Not provided ({orderSourceLabel(orderSource)} order)</span>}
                </dd>
              </div>
              {deliveryAddress && (
                <div>
                  <dt>Address</dt>
                  <dd>{deliveryAddress}</dd>
                </div>
              )}
              <div>
                <dt>Delivery City</dt>
                <dd><strong>{req.city}</strong></dd>
              </div>
            </dl>

            <div className="custom-ledger-box">
              <div className="custom-ledger-row">
                <div>
                  <strong>Stage 1 · 60% Advance</strong>
                  <div className="muted" style={{ fontSize: "0.78rem" }}>
                    {stage.pay.isAdvancePaid
                      ? "✓ Verified & Paid"
                      : stage.pay.isAdvancePending
                      ? "⏳ Pending Verification"
                      : "Awaiting Payment"}
                    {advMethod ? ` · ${paymentLabel(advMethod)}` : ""}
                    {req.cardLast4 && advMethod === "CARD" ? ` (•••• ${req.cardLast4})` : ""}
                  </div>
                  {advRef && (
                    <div className="muted" style={{ fontSize: "0.76rem", wordBreak: "break-all" }}>
                      {advRef}
                    </div>
                  )}
                  {advanceReceiptUrl && (
                    <a href={advanceReceiptUrl} target="_blank" rel="noreferrer" className="link" style={{ fontSize: "0.78rem", display: "inline-block", marginTop: "0.2rem" }}>
                      View 60% Bank Receipt ↗
                    </a>
                  )}
                </div>
                <strong className="num">{stage.pay.total > 0 ? formatPKR(stage.pay.advanceAmount) : "—"}</strong>
              </div>

              <div className="custom-ledger-row">
                <div>
                  <strong>Stage 2 · 40% Final Balance</strong>
                  <div className="muted" style={{ fontSize: "0.78rem" }}>
                    {stage.pay.isBalancePaid
                      ? "✓ Verified & 100% Paid"
                      : stage.pay.isBalancePending
                      ? "⏳ Pending Verification"
                      : "Due When Product Ready"}
                    {req.balancePaymentMethod ? ` · ${paymentLabel(req.balancePaymentMethod)}` : ""}
                  </div>
                  {balRef && (
                    <div className="muted" style={{ fontSize: "0.76rem", wordBreak: "break-all" }}>
                      {balRef}
                    </div>
                  )}
                  {balanceReceiptUrl && (
                    <a href={balanceReceiptUrl} target="_blank" rel="noreferrer" className="link" style={{ fontSize: "0.78rem", display: "inline-block", marginTop: "0.2rem" }}>
                      View 40% Bank Receipt ↗
                    </a>
                  )}
                </div>
                <strong className="num">{stage.pay.total > 0 ? formatPKR(stage.pay.balanceAmount) : "—"}</strong>
              </div>
            </div>
          </div>

          <div className="custom-info-card">
            <div className="custom-info-card-title">Design Brief &amp; Reference Material</div>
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

            {hasLegacySpecs && (
              <div className="custom-spec-pills">
                {req.dimensions && <span><strong>Size:</strong> {req.dimensions}</span>}
                {req.finish && <span><strong>Finish:</strong> {req.finish}</span>}
                {req.quantity > 1 && <span><strong>Qty:</strong> {req.quantity}</span>}
                {req.budget && <span><strong>Budget:</strong> {req.budget}</span>}
              </div>
            )}

            {refImgs.length > 0 && (
              <div>
                <div className="muted" style={{ fontSize: "0.78rem", fontWeight: 700, marginBottom: "0.45rem", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Customer Reference Photos ({refImgs.length}) — click to enlarge
                </div>
                <div className="custom-photo-grid">
                  {refImgs.map((url, idx) => (
                    <a key={url} href={url} target="_blank" rel="noreferrer" className="custom-photo-tile">
                      <img
                        src={optimizeImageUrl(url, 240)}
                        alt={`Customer reference ${idx + 1}`}
                        loading="lazy"
                        decoding="async"
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {(proofImage || readyImage) && (
              <div className="custom-workshop-preview-strip">
                {proofImage && (
                  <a href={proofImage} target="_blank" rel="noreferrer" className="custom-mini-badge-link">
                    ✓ Digital Proof Attached ↗
                  </a>
                )}
                {readyImage && (
                  <a href={readyImage} target="_blank" rel="noreferrer" className="custom-mini-badge-link is-success">
                    ✓ Finished Photo Attached ↗
                  </a>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Band 3: Official Metal Canvas Receipt & Cost Breakdown Builder */}
        <section className="receipt-builder" id={`receipt-editor-${req.id}`}>
          <div className="receipt-builder-head">
            <div>
              <span className="eyebrow">Metal Canvas Original Receipt Editor</span>
              <h3 style={{ margin: "0.15rem 0 0", fontSize: "1.02rem" }}>
                Itemized Workshop Cost Breakdown &amp; City Shipping ({req.city})
              </h3>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
              <strong className="price" style={{ fontSize: "1.02rem" }}>
                Total: {formatPKR(receiptTotals.grandTotal)}
              </strong>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                id={`toggle-receipt-editor-${req.id}`}
                onClick={() => setReceiptOpen((v) => !v)}
              >
                {receiptOpen ? "Hide Receipt Editor ↑" : hasSavedReceipt ? "Edit Official Receipt ↓" : "+ Build Official Receipt ↓"}
              </button>
            </div>
          </div>

          {receiptOpen && (
            <div className="receipt-builder-body">
              {receipt.sections.map((sec, secIdx) => {
                const secSubtotal = receiptTotals.sections[secIdx]?.subtotal || 0;
                const presets = WORKSHOP_QUICK_PRESETS[sec.id] || [];
                return (
                  <div className="receipt-sec-card" key={sec.id || secIdx}>
                    <div className="receipt-sec-head">
                      <input
                        type="text"
                        className="input receipt-sec-title-input"
                        value={sec.title}
                        onChange={(e) => updateSectionTitle(secIdx, e.target.value)}
                        aria-label="Expense section title"
                      />
                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                        <span className="muted" style={{ fontSize: "0.82rem", fontWeight: 700 }}>
                          Subtotal: {formatPKR(secSubtotal)}
                        </span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          id={`receipt-add-item-${req.id}-${sec.id}`}
                          onClick={() => addItemToSection(secIdx)}
                        >
                          + Add Item
                        </button>
                        {receipt.sections.length > 1 && (
                          <button
                            type="button"
                            className="text-btn"
                            style={{ color: "var(--danger)", fontSize: "0.8rem" }}
                            onClick={() => removeSection(secIdx)}
                          >
                            Remove section
                          </button>
                        )}
                      </div>
                    </div>

                    {presets.length > 0 && (
                      <div className="receipt-presets-bar" aria-label={`Quick add ${sec.title}`}>
                        <span className="muted" style={{ fontSize: "0.74rem", fontWeight: 600 }}>Quick add:</span>
                        {presets.map((pr) => (
                          <button
                            key={pr.name}
                            type="button"
                            className="receipt-preset-chip"
                            onClick={() => addItemToSection(secIdx, pr)}
                          >
                            + {pr.name}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="receipt-items-grid">
                      <div className="receipt-item-row receipt-item-header">
                        <span>Item / Material / Expense</span>
                        <span>Unit</span>
                        <span>Qty</span>
                        <span>Rate (PKR)</span>
                        <span style={{ textAlign: "right" }}>Total</span>
                        <span />
                      </div>
                      {sec.items.length === 0 ? (
                        <div className="muted" style={{ fontSize: "0.82rem", padding: "0.4rem 0" }}>
                          No items in this section yet — click <strong>+ Add Item</strong> or pick a quick-add item above.
                        </div>
                      ) : (
                        sec.items.map((it, itemIdx) => {
                          const lineTotal = Math.round((Number(it.qty) || 0) * (Number(it.unitPrice) || 0));
                          return (
                            <div className="receipt-item-row" key={it.id || itemIdx}>
                              <input
                                type="text"
                                className="input receipt-input"
                                placeholder="e.g. MS Pipes, Welding Rods, Electricity…"
                                value={it.name}
                                onChange={(e) => updateItem(secIdx, itemIdx, "name", e.target.value)}
                              />
                              <input
                                type="text"
                                className="input receipt-input"
                                placeholder="ft / pcs"
                                maxLength={24}
                                value={it.unit || ""}
                                onChange={(e) => updateItem(secIdx, itemIdx, "unit", e.target.value)}
                              />
                              <input
                                type="number"
                                min="0"
                                step="any"
                                className="input receipt-input"
                                placeholder="Qty"
                                value={it.qty}
                                onChange={(e) => updateItem(secIdx, itemIdx, "qty", e.target.value)}
                              />
                              <input
                                type="number"
                                min="0"
                                step="1"
                                className="input receipt-input"
                                placeholder="Price"
                                value={it.unitPrice}
                                onChange={(e) => updateItem(secIdx, itemIdx, "unitPrice", e.target.value)}
                              />
                              <span className="num receipt-line-total">{formatPKR(lineTotal)}</span>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                style={{ padding: "0.25rem 0.5rem" }}
                                aria-label="Remove expense row"
                                onClick={() => removeItem(secIdx, itemIdx)}
                              >
                                ×
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Add a Brand-New Custom Expense Section */}
              <div className="receipt-add-section-row">
                <input
                  type="text"
                  className="input receipt-input"
                  style={{ flex: "1 1 180px", minWidth: 0, width: "100%" }}
                  placeholder="Add new expense category (e.g. Powder Coating Vendor, Wood Top, Installation)…"
                  value={newSectionTitle}
                  onChange={(e) => setNewSectionTitle(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  id={`receipt-add-section-${req.id}`}
                  onClick={addCustomSection}
                >
                  + Add Custom Section
                </button>
              </div>

              {/* City-Based Shipping Cost, Discount, Crafting Time & Live Official Totals */}
              <div className="receipt-footer-grid">
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor={`rc-ship-city-${req.id}`}>Customer Delivery City</label>
                    <input
                      id={`rc-ship-city-${req.id}`}
                      type="text"
                      className="input receipt-input"
                      value={receipt.shippingCity}
                      onChange={(e) => setReceipt((r) => ({ ...r, shippingCity: e.target.value }))}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`rc-ship-cost-${req.id}`}>
                      Shipping Cost for {receipt.shippingCity || req.city} (PKR) *
                    </label>
                    <input
                      id={`rc-ship-cost-${req.id}`}
                      type="number"
                      min="0"
                      step="1"
                      className="input receipt-input"
                      placeholder="0 for Free delivery"
                      value={receipt.shippingCost}
                      onChange={(e) => setReceipt((r) => ({ ...r, shippingCost: e.target.value }))}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`rc-discount-${req.id}`}>Workshop Discount (PKR, optional)</label>
                    <input
                      id={`rc-discount-${req.id}`}
                      type="number"
                      min="0"
                      step="1"
                      className="input receipt-input"
                      value={receipt.discount}
                      onChange={(e) => setReceipt((r) => ({ ...r, discount: e.target.value }))}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`rc-est-${req.id}`}>Estimated Crafting &amp; Delivery Time</label>
                    <input
                      id={`rc-est-${req.id}`}
                      type="text"
                      className="input receipt-input"
                      placeholder="e.g. 5–7 working days"
                      value={receipt.estimatedDays}
                      onChange={(e) => setReceipt((r) => ({ ...r, estimatedDays: e.target.value }))}
                    />
                  </div>
                  <div className="field full">
                    <label htmlFor={`rc-note-${req.id}`}>Original Receipt Terms / Warranty Note</label>
                    <textarea
                      id={`rc-note-${req.id}`}
                      className="textarea"
                      rows={2}
                      value={receipt.receiptNote}
                      onChange={(e) => setReceipt((r) => ({ ...r, receiptNote: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="receipt-live-summary">
                  <div className="receipt-section-label">Official Metal Canvas Receipt Totals</div>
                  <div className="summary-row">
                    <span>Materials, Machinery &amp; Services</span>
                    <span className="num">{formatPKR(receiptTotals.itemsSubtotal)}</span>
                  </div>
                  <div className="summary-row">
                    <span>Shipping ({receipt.shippingCity || req.city})</span>
                    <span className="num">
                      {receiptTotals.shippingCost === 0 ? "Free" : formatPKR(receiptTotals.shippingCost)}
                    </span>
                  </div>
                  {receiptTotals.discount > 0 && (
                    <div className="summary-row" style={{ color: "var(--success)" }}>
                      <span>Discount</span>
                      <span className="num">−{formatPKR(receiptTotals.discount)}</span>
                    </div>
                  )}
                  <div className="summary-row summary-total">
                    <span>Grand Total</span>
                    <span className="num">{formatPKR(receiptTotals.grandTotal)}</span>
                  </div>
                  <div className="muted" style={{ fontSize: "0.8rem", marginTop: "0.45rem", display: "grid", gap: "0.2rem" }}>
                    <div>
                      <strong>60% Mandatory Advance:</strong> {formatPKR(receiptTotals.advanceAmount)}
                    </div>
                    <div>
                      <strong>40% Balance When Ready:</strong> {formatPKR(receiptTotals.balanceAmount)}
                    </div>
                  </div>
                  <div style={{ display: "grid", gap: "0.45rem", marginTop: "0.75rem" }}>
                    <button
                      type="button"
                      className="btn btn-brass btn-sm btn-block"
                      id={`send-official-receipt-${req.id}`}
                      disabled={savingReceipt || receiptTotals.grandTotal <= 0}
                      onClick={saveAndSendReceipt}
                    >
                      {savingReceipt ? "Sending Official Receipt…" : "Save & Send Official Receipt to Customer"}
                    </button>
                    {hasSavedReceipt && (
                      <Link
                        href={`/admin/custom-orders/${req.id}/receipt`}
                        target="_blank"
                        className="btn btn-ghost btn-sm btn-block"
                      >
                        Open / Print Original Receipt ↗
                      </Link>
                    )}
                  </div>
                </div>
              </div>

              {receiptSavedMsg && (
                <div className="alert alert-success" role="status">
                  {receiptSavedMsg}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Band 4: Collapsible Customer Message Thread */}
        <section className="custom-chat-box">
          <div className="custom-chat-head">
            <strong style={{ fontSize: "0.9rem" }}>On-Website Customer Thread ({messages.length})</strong>
            <button
              type="button"
              className="text-btn"
              style={{ fontSize: "0.82rem", fontWeight: 700 }}
              onClick={() => setChatOpen((v) => !v)}
            >
              {chatOpen ? "Hide Messages ↑" : "Open Messages ↓"}
            </button>
          </div>
          {chatOpen && (
            <div style={{ display: "grid", gap: "0.65rem", marginTop: "0.65rem" }}>
              {messages.length === 0 ? (
                <p className="muted" style={{ margin: 0, fontSize: "0.84rem" }}>
                  No messages yet. Any message you send here appears in the customer&apos;s tracker and triggers an email alert.
                </p>
              ) : (
                <div className="msg-thread">
                  {messages.map((m) => (
                    <div key={m.id} className={`msg-bubble ${m.senderRole === "ADMIN" ? "from-admin" : "from-customer"}`}>
                      <div style={{ fontSize: "0.74rem", opacity: 0.78 }}>
                        <strong>{m.senderName}</strong> ({m.senderRole === "ADMIN" ? "Workshop" : "Customer"}) ·{" "}
                        {fmtDateTime(m.createdAt)}
                      </div>
                      <div style={{ fontSize: "0.88rem", whiteSpace: "pre-wrap", marginTop: "0.18rem" }}>{m.body}</div>
                      {m.attachmentUrl && (
                        <a href={m.attachmentUrl} target="_blank" rel="noreferrer" style={{ display: "inline-block", marginTop: "0.35rem" }}>
                          <img
                            src={optimizeImageUrl(m.attachmentUrl, 200)}
                            alt="Uploaded attachment"
                            loading="lazy"
                            decoding="async"
                            style={{ width: 88, height: 88, objectFit: "cover", borderRadius: 6, border: "1px solid var(--line)" }}
                          />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <form onSubmit={sendChat} style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                <input
                  type="text"
                  className="input"
                  style={{ flex: "1 1 180px", minWidth: 0, height: 40 }}
                  placeholder="Write an update or question to the customer (emailed automatically)…"
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                />
                <button type="submit" className="btn btn-sm" disabled={sendingMsg || !msgText.trim()}>
                  {sendingMsg ? "Sending…" : "Send Message"}
                </button>
              </form>
            </div>
          )}
        </section>
      </div>
    </article>
  );
}

export default function AdminCustomOrdersClient({ requests, initialShowcaseItems = [] }) {
  const router = useRouter();
  const [items, setItems] = useState(requests);
  const [showcaseItems, setShowcaseItems] = useState(initialShowcaseItems);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [showcaseOpen, setShowcaseOpen] = useState(false);
  const [showcasePrefill, setShowcasePrefill] = useState(null);
  const [showcaseKey, setShowcaseKey] = useState(0);
  const [sourceFilter, setSourceFilter] = useState("ALL"); // ALL | WEBSITE | EXTERNAL
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  const externalCount = items.filter((r) => getCustomOrderSource(r) !== "WEBSITE").length;
  const websiteCount = items.length - externalCount;

  const filtered = items.filter((r) => {
    const src = getCustomOrderSource(r);
    if (sourceFilter === "WEBSITE" && src !== "WEBSITE") return false;
    if (sourceFilter === "EXTERNAL" && src === "WEBSITE") return false;
    if (!q) return true;
    return [r.requestNo, r.itemType, r.name, r.phone, r.email, r.city, orderSourceLabel(src)]
      .filter(Boolean)
      .some((val) => String(val).toLowerCase().includes(q));
  });

  function handleExternalCreated(newReq) {
    setItems((prev) => [newReq, ...prev.filter((r) => r.id !== newReq.id)]);
    router.refresh();
  }

  function handlePromoteToShowcase(prefillData) {
    setCreatorOpen(false);
    setShowcasePrefill(prefillData);
    setShowcaseKey((k) => k + 1);
    setShowcaseOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div style={{ display: "grid", gap: "1.15rem" }}>
      {/* Top Action Bar: Create External / Facebook Order, Manage Completed Showcase & Channel Filter */}
      <div className="external-order-toolbar">
        <div style={{ display: "flex", gap: "0.55rem", flexWrap: "wrap", alignItems: "center" }}>
          <button
            type="button"
            className="btn btn-brass btn-sm"
            id="open-external-receipt-creator"
            onClick={() => {
              setShowcaseOpen(false);
              setCreatorOpen((v) => !v);
            }}
          >
            {creatorOpen ? "Hide External Receipt Editor ↑" : "+ Create Facebook / External Order & Receipt"}
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            id="open-custom-showcase-manager"
            onClick={() => {
              setCreatorOpen(false);
              setShowcasePrefill(null);
              setShowcaseKey((k) => k + 1);
              setShowcaseOpen((v) => !v);
            }}
          >
            {showcaseOpen
              ? "Hide Completed Showcase Manager ↑"
              : `Completed Work Showcase (${showcaseItems.length})`}
          </button>
        </div>

        <div className="source-filter-group" role="group" aria-label="Filter by order source">
          <button
            type="button"
            className={`source-pill ${sourceFilter === "ALL" ? "active" : ""}`}
            onClick={() => setSourceFilter("ALL")}
          >
            All ({items.length})
          </button>
          <button
            type="button"
            className={`source-pill ${sourceFilter === "WEBSITE" ? "active" : ""}`}
            onClick={() => setSourceFilter("WEBSITE")}
          >
            Website ({websiteCount})
          </button>
          <button
            type="button"
            className={`source-pill ${sourceFilter === "EXTERNAL" ? "active" : ""}`}
            onClick={() => setSourceFilter("EXTERNAL")}
          >
            Facebook / External ({externalCount})
          </button>
        </div>
      </div>

      {creatorOpen && (
        <AdminExternalOrderCreator
          onCreated={handleExternalCreated}
          onClose={() => setCreatorOpen(false)}
        />
      )}

      {showcaseOpen && (
        <AdminCustomShowcaseManager
          key={showcaseKey}
          items={showcaseItems}
          prefill={showcasePrefill}
          onItemsChange={(next) => {
            setShowcaseItems(next);
            router.refresh();
          }}
          onClose={() => setShowcaseOpen(false)}
        />
      )}

      {items.length === 0 ? (
        <div className="empty">
          <h3>No custom design requests in this view</h3>
          <p className="muted">
            When customers submit custom orders on the website — or when you add a Facebook, Instagram, or walk-in
            order using the <strong>+ Create Facebook / External Order &amp; Receipt</strong> editor above — they appear
            here with full Official Metal Canvas Receipts and PDF downloads.
          </p>
        </div>
      ) : (
        <>
          <div className="admin-custom-search-bar">
            <input
              type="search"
              className="input"
              placeholder="Search by CR-#, customer name, phone, city, product, or Facebook…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search custom design orders"
            />
            {query && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setQuery("")}>
                Clear
              </button>
            )}
            <span className="muted" style={{ fontSize: "0.84rem", marginLeft: "auto" }}>
              Showing <strong>{filtered.length}</strong> of {items.length}
            </span>
          </div>

          {filtered.length === 0 ? (
            <div className="empty">
              <h3>No matching custom orders</h3>
              <p className="muted">Try a different request number, customer name, phone, city, or source filter.</p>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setQuery("");
                  setSourceFilter("ALL");
                }}
              >
                Show all ({items.length})
              </button>
            </div>
          ) : (
            filtered.map((req) => (
              <CustomRequestCard
                key={req.id}
                req={req}
                onPromoteToShowcase={handlePromoteToShowcase}
              />
            ))
          )}
        </>
      )}
    </div>
  );
}

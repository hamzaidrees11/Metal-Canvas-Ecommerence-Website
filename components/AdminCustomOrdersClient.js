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
  sanitizeCustomReceipt,
  splitAdminNotesAndReceipt,
} from "@/lib/custom-receipt";
import { fetchJson } from "@/lib/fetch-safe";

function uid(prefix = "row") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function CustomRequestCard({ req }) {
  const router = useRouter();
  const initialParsed = splitAdminNotesAndReceipt(req.adminNotes);
  const initialReceipt =
    initialParsed.receipt ||
    createDefaultCustomReceipt({
      requestNo: req.requestNo,
      city: req.city,
    });

  const [status, setStatus] = useState(req.status);
  const [quotedPrice, setQuotedPrice] = useState(req.quotedPrice ?? "");
  const [adminNotes, setAdminNotes] = useState(initialParsed.notes || "");
  const [proofImage, setProofImage] = useState(req.proofImage || "");
  const [readyImage, setReadyImage] = useState(req.readyImage || "");
  const [paymentStatus, setPaymentStatus] = useState(req.paymentStatus || "UNPAID");

  // Highly Customizable Official Receipt & Cost Breakdown Editor state
  const [receiptOpen, setReceiptOpen] = useState(req.status === "NEW" || Boolean(initialParsed.receipt));
  const [hasSavedReceipt, setHasSavedReceipt] = useState(Boolean(initialParsed.receipt));
  const [receipt, setReceipt] = useState(initialReceipt);
  const [newSectionTitle, setNewSectionTitle] = useState("");
  const [savingReceipt, setSavingReceipt] = useState(false);
  const [receiptSavedMsg, setReceiptSavedMsg] = useState("");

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
  const receiptTotals = calculateCustomReceiptTotals(receipt);
  const liveQuoteNum = quotedPrice === "" ? 0 : Math.max(0, Math.round(Number(quotedPrice) || 0));
  const split = computeCustomPaymentSplit(liveQuoteNum);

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

  async function saveAndSendReceipt() {
    if (savingReceipt || saving) return;
    setError("");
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
    const { ok, error: reqErr } = await fetchJson(`/api/custom-requests/${req.id}`, {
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
    setStatus(nextStatus);
    setQuotedPrice(String(totals.grandTotal));
    setHasSavedReceipt(true);
    setReceiptSavedMsg(`✓ Official Metal Canvas Receipt (${formatPKR(totals.grandTotal)}) saved & emailed to ${req.email}!`);
    router.refresh();
  }

  async function saveStatus(e) {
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
              ? ` · Official Receipt: ${formatPKR(req.quotedPrice)} (60% Adv: ${formatPKR(computeCustomPaymentSplit(req.quotedPrice).advanceAmount)} · 40% Ready: ${formatPKR(computeCustomPaymentSplit(req.quotedPrice).balanceAmount)})`
              : ""}
          </div>
        </div>
        <div className="row-actions" style={{ flexWrap: "wrap" }}>
          {hasSavedReceipt && (
            <Link
              href={`/admin/custom-orders/${req.id}/receipt`}
              target="_blank"
              className="btn btn-brass btn-sm"
              id={`open-receipt-${req.id}`}
            >
              Original Receipt ↗
            </Link>
          )}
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

        {/* Official Metal Canvas Receipt & Cost Breakdown Builder */}
        <section className="receipt-builder" id={`receipt-editor-${req.id}`}>
          <div className="receipt-builder-head">
            <div>
              <span className="eyebrow">Metal Canvas Original Receipt Editor</span>
              <h3 style={{ margin: "0.15rem 0 0", fontSize: "1.08rem" }}>
                Itemized Workshop Cost Breakdown &amp; City Shipping ({req.city})
              </h3>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
              <strong className="price" style={{ fontSize: "1.05rem" }}>
                Total: {formatPKR(receiptTotals.grandTotal)}
              </strong>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                id={`toggle-receipt-editor-${req.id}`}
                onClick={() => setReceiptOpen((v) => !v)}
              >
                {receiptOpen ? "Hide Editor ↑" : hasSavedReceipt ? "Edit Official Receipt ↓" : "+ Build Official Receipt ↓"}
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
                  style={{ flex: 1, minWidth: 200 }}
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

        {/* Order Status, Proof/Finished Photos & Payment Verification Controls (No Courier Tracking Clutter) */}
        <form onSubmit={saveStatus} style={{ display: "grid", gap: "0.75rem", paddingTop: "0.75rem", borderTop: "1px solid var(--line)" }}>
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
              style={{ width: 155, padding: "0.4rem 0.65rem", height: "auto" }}
              placeholder="Total Quote PKR"
              value={quotedPrice}
              onChange={(e) => setQuotedPrice(e.target.value)}
            />
            <input
              type="text"
              className="input"
              style={{ flex: 1, minWidth: 200, padding: "0.4rem 0.65rem", height: "auto" }}
              placeholder="Workshop note (emailed to customer)…"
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
            <button type="submit" className="btn btn-brass btn-sm" disabled={saving || Boolean(uploadingKey)}>
              {saving ? "Saving…" : "Save Status & Email Customer"}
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
              style={{ flex: 1, minWidth: 220, padding: "0.4rem 0.65rem", height: "auto" }}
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
        <p className="muted">When customers submit custom shelves, stands, partitions, or art briefs, they appear here for itemized Official Metal Canvas Receipt quoting, 60% advance approval, and 40% balance collection.</p>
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

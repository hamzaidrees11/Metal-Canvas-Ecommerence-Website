"use client";

import { useState } from "react";
import Link from "next/link";
import { PROVINCES, formatPKR, optimizeImageUrl } from "@/lib/store";
import {
  EXTERNAL_ORDER_SOURCES,
  WORKSHOP_QUICK_PRESETS,
  calculateCustomReceiptTotals,
  createDefaultCustomReceipt,
  generateSuggestedOrderNo,
  orderSourceLabel,
  sanitizeCustomReceipt,
  validateExternalOrderNo,
} from "@/lib/custom-receipt";
import { getCitiesForProvince, validateCityInProvince } from "@/lib/pakistan-locations";
import {
  sanitizeNameInput,
  sanitizePhoneInput,
  validateEmail,
  validateFullName,
  validatePakPhone,
} from "@/lib/auth-validation";
import { fetchJson } from "@/lib/fetch-safe";

function uid(prefix = "ext") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

const INITIAL_PAYMENT_OPTIONS = [
  {
    value: "QUOTED_UNPAID",
    label: "Official Receipt Ready (Awaiting 60% Advance)",
  },
  {
    value: "ADVANCE_PAID",
    label: "60% Advance Already Received (Start Workshop Production)",
  },
  {
    value: "READY_FOR_BALANCE",
    label: "Product Ready (Request Remaining 40% Balance)",
  },
  {
    value: "PAID_COMPLETED",
    label: "100% Paid & Completed (Save Official Record)",
  },
];

function makeInitialForm() {
  return {
    orderSource: "FACEBOOK",
    orderNo: generateSuggestedOrderNo("FACEBOOK"),
    name: "",
    phone: "",
    email: "",
    province: "Punjab",
    city: "",
    deliveryAddress: "",
    title: "",
    quantity: 1,
    description: "",
    adminNotes: "",
    initialPaymentState: "QUOTED_UNPAID",
    sendEmail: true,
  };
}

export default function AdminExternalOrderCreator({ onCreated, onClose }) {
  const [form, setForm] = useState(makeInitialForm);
  const [orderNoEditedManually, setOrderNoEditedManually] = useState(false);
  const [copiedOrderNo, setCopiedOrderNo] = useState(false);
  const [receipt, setReceipt] = useState(() =>
    createDefaultCustomReceipt({ orderSource: "FACEBOOK", city: "" })
  );
  const [cityTouchedManually, setCityTouchedManually] = useState(false);
  const [referenceImgs, setReferenceImgs] = useState([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [createdOrder, setCreatedOrder] = useState(null);

  const provinceCities = getCitiesForProvince(form.province);
  const receiptTotals = calculateCustomReceiptTotals(receipt);
  const resolvedCityLabel =
    form.city.trim() && form.province ? `${form.city.trim()}, ${form.province}` : form.city.trim() || form.province || "Pakistan";

  function updateField(key, rawValue) {
    let val = rawValue;
    if (key === "name") val = sanitizeNameInput(val);
    if (key === "phone") val = sanitizePhoneInput(val);
    if (key === "orderNo") {
      val = String(val || "")
        .toUpperCase()
        .replace(/[^A-Z0-9\s_-]/g, "")
        .slice(0, 32);
      setOrderNoEditedManually(true);
    }
    setForm((prev) => {
      const next = { ...prev, [key]: val };
      if ((key === "city" || key === "province") && !cityTouchedManually) {
        const nextCity = key === "city" ? val.trim() : prev.city.trim();
        const nextProv = key === "province" ? val : prev.province;
        const label = nextCity && nextProv ? `${nextCity}, ${nextProv}` : nextCity || nextProv;
        setReceipt((r) => ({ ...r, shippingCity: label }));
      }
      if (key === "orderSource") {
        setReceipt((r) => ({ ...r, orderSource: val }));
        if (!orderNoEditedManually) {
          next.orderNo = generateSuggestedOrderNo(val);
        }
      }
      return next;
    });
    if (error) setError("");
  }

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
                  ? {
                      id: uid("item"),
                      name: preset.name,
                      unit: preset.unit || "",
                      qty: preset.qty ?? 1,
                      unitPrice: preset.unitPrice ?? 0,
                    }
                  : { id: uid("item"), name: "", unit: "pcs", qty: 1, unitPrice: 0 },
              ],
            }
          : s
      ),
    }));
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
  }

  function removeItem(secIdx, itemIdx) {
    setReceipt((prev) => ({
      ...prev,
      sections: prev.sections.map((s, idx) =>
        idx === secIdx ? { ...s, items: s.items.filter((_, j) => j !== itemIdx) } : s
      ),
    }));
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
  }

  function removeSection(secIdx) {
    if (receipt.sections.length <= 1) return;
    setReceipt((prev) => ({
      ...prev,
      sections: prev.sections.filter((_, idx) => idx !== secIdx),
    }));
  }

  async function uploadReferencePhoto(e) {
    const file = e.target.files?.[0];
    if (!file || referenceImgs.length >= 3) return;
    setUploadingPhoto(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const { ok, data, error: reqErr } = await fetchJson("/api/upload", {
        method: "POST",
        body: fd,
        timeoutMs: 30_000,
      });
      if (!ok) {
        setError(reqErr || "Could not upload reference photo.");
      } else {
        setReferenceImgs((prev) => [...prev, data.url].slice(0, 3));
      }
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  }

  function resetCreator() {
    setForm(makeInitialForm());
    setOrderNoEditedManually(false);
    setCopiedOrderNo(false);
    setReceipt(createDefaultCustomReceipt({ orderSource: "FACEBOOK", city: "" }));
    setCityTouchedManually(false);
    setReferenceImgs([]);
    setNewSectionTitle("");
    setError("");
    setCreatedOrder(null);
  }

  async function copySavedOrderNo(code) {
    if (!code) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const ta = document.createElement("textarea");
        ta.value = code;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopiedOrderNo(true);
      setTimeout(() => setCopiedOrderNo(false), 2200);
    } catch {}
  }

  async function submitExternalOrder(e) {
    e.preventDefault();
    if (saving || uploadingPhoto) return;
    setError("");

    const orderNoCheck = validateExternalOrderNo(form.orderNo);
    if (!orderNoCheck.ok) return setError(orderNoCheck.error);

    const nameCheck = validateFullName(form.name);
    if (!nameCheck.ok) return setError(nameCheck.error);

    const phoneCheck = validatePakPhone(form.phone, { required: true });
    if (!phoneCheck.ok) return setError(phoneCheck.error);

    if (form.email.trim()) {
      const emailCheck = validateEmail(form.email);
      if (!emailCheck.ok) return setError(emailCheck.error);
    }

    if (!PROVINCES.includes(form.province)) {
      return setError("Please select the customer's province first.");
    }
    const locCheck = validateCityInProvince(form.city, form.province);
    if (!locCheck.ok) return setError(locCheck.error);

    if (form.title.trim().length < 3) {
      return setError("Please enter the product or custom item title (at least 3 characters).");
    }

    const cleanedReceipt = sanitizeCustomReceipt(
      {
        ...receipt,
        orderSource: form.orderSource,
        deliveryAddress: form.deliveryAddress.trim(),
        shippingCity: receipt.shippingCity.trim() || `${locCheck.city}, ${form.province}`,
      },
      {
        fallbackCity: `${locCheck.city}, ${form.province}`,
        dropEmptyRows: true,
      }
    );
    const cleanedTotals = calculateCustomReceiptTotals(cleanedReceipt);
    if (!cleanedReceipt || cleanedTotals.grandTotal <= 0) {
      return setError("Please enter at least one material, service, or shipping price so the receipt total is greater than Rs 0.");
    }

    setSaving(true);
    const { ok, data, error: reqErr } = await fetchJson("/api/admin/custom-orders", {
      method: "POST",
      body: JSON.stringify({
        orderSource: form.orderSource,
        orderNo: orderNoCheck.value,
        name: nameCheck.value,
        phone: phoneCheck.value,
        email: form.email.trim(),
        province: form.province,
        city: locCheck.city,
        deliveryAddress: form.deliveryAddress.trim(),
        title: form.title.trim(),
        quantity: Math.max(1, parseInt(form.quantity, 10) || 1),
        description: form.description.trim() || form.title.trim(),
        adminNotes: form.adminNotes.trim(),
        referenceImgs,
        initialPaymentState: form.initialPaymentState,
        sendEmail: Boolean(form.email.trim() && form.sendEmail),
        receipt: cleanedReceipt,
      }),
    });
    setSaving(false);

    if (!ok) {
      return setError(reqErr || "Could not save external order & receipt.");
    }

    setCreatedOrder({
      request: data.request,
      pdfUrl: data.pdfUrl,
      printUrl: data.printUrl,
      sourceLabel: orderSourceLabel(form.orderSource),
    });
    if (onCreated) onCreated(data.request);
  }

  if (createdOrder) {
    const req = createdOrder.request;
    return (
      <section className="panel external-order-creator" id="external-order-saved-panel">
        <div className="external-creator-head">
          <div>
            <span className="eyebrow" style={{ color: "var(--success)" }}>
              ✓ Saved to Website System · {createdOrder.sourceLabel} Order
            </span>
            <h2 style={{ margin: "0.2rem 0 0", fontSize: "1.35rem" }}>
              Official Receipt Generated: {req.requestNo}
            </h2>
            <p className="muted" style={{ margin: "0.3rem 0 0", fontSize: "0.9rem" }}>
              <strong>{req.name}</strong> ({req.phone} · {req.city}) — <strong>{req.itemType}</strong> · Grand Total:{" "}
              <strong>{formatPKR(req.quotedPrice)}</strong> (60% Advance: {formatPKR(req.advanceAmount)} · 40% Balance:{" "}
              {formatPKR(req.balanceAmount)}).
            </p>
          </div>
          {onClose && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
              Close
            </button>
          )}
        </div>

        <div className="alert alert-success" style={{ marginTop: "0.85rem" }}>
          This {createdOrder.sourceLabel} order is now saved permanently in your Metal Canvas database with Order No{" "}
          <strong>{req.requestNo}</strong>. Share this Order No with the customer so they can track progress, download
          the Official A4 PDF, and upload 60%/40% receipts on the <strong>Custom Design</strong> page.
        </div>

        <div style={{ display: "flex", gap: "0.65rem", flexWrap: "wrap", marginTop: "1rem" }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            id="external-copy-order-no"
            onClick={() => copySavedOrderNo(req.requestNo)}
          >
            {copiedOrderNo ? `Copied ${req.requestNo} ✓` : `Copy Order No (${req.requestNo})`}
          </button>
          <a href={createdOrder.pdfUrl} className="btn btn-brass btn-sm" id="external-download-pdf">
            Download Official A4 PDF (Share on {createdOrder.sourceLabel}) ↓
          </a>
          <Link href={createdOrder.printUrl} target="_blank" className="btn btn-ghost btn-sm" id="external-open-print">
            Open / Print Original Receipt ↗
          </Link>
          <Link
            href={`/custom-design?track=${encodeURIComponent(req.requestNo)}`}
            target="_blank"
            className="btn btn-ghost btn-sm"
          >
            Open Customer Track View ↗
          </Link>
          <button type="button" className="btn btn-ghost btn-sm" onClick={resetCreator}>
            + Create Another External Order
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="panel external-order-creator" id="external-order-creator-panel">
      <div className="external-creator-head">
        <div>
          <span className="eyebrow">External / Off-Site Order Receipt Creator</span>
          <h2 style={{ margin: "0.2rem 0 0", fontSize: "1.35rem" }}>
            Create Facebook / External Order &amp; Official Receipt
          </h2>
          <p className="muted" style={{ margin: "0.3rem 0 0", fontSize: "0.88rem" }}>
            For orders received via Facebook, Instagram, Phone, or Workshop visit — build a full itemized Metal Canvas
            Original Receipt and save the order directly into your website database &amp; PDF archive.
          </p>
        </div>
        {onClose && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Cancel
          </button>
        )}
      </div>

      <form onSubmit={submitExternalOrder} style={{ display: "grid", gap: "1.2rem", marginTop: "1.1rem" }} noValidate>
        {/* Step 1: Order Source & Order Number */}
        <div className="external-creator-block">
          <div className="custom-info-card-title">1. Order Channel &amp; Trackable Order No *</div>
          <div className="source-pill-row" role="radiogroup" aria-label="Order source">
            {EXTERNAL_ORDER_SOURCES.map((src) => {
              const active = form.orderSource === src.id;
              return (
                <button
                  key={src.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`source-pill ${active ? "active" : ""}`}
                  onClick={() => updateField("orderSource", src.id)}
                >
                  {src.label}
                </button>
              );
            })}
          </div>
          <div className="field" style={{ marginTop: "0.25rem" }}>
            <label htmlFor="ext-order-no">Order No (Customer enters this on Custom Design to track)</label>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
              <input
                id="ext-order-no"
                type="text"
                className="input"
                style={{ flex: "1 1 200px", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontWeight: 700 }}
                maxLength={32}
                placeholder="e.g. FB-261216-A1B2 or FB-1001 (leave blank to auto-generate)"
                value={form.orderNo}
                onChange={(e) => updateField("orderNo", e.target.value)}
              />
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                id="ext-generate-order-no"
                onClick={() => {
                  setOrderNoEditedManually(false);
                  setForm((prev) => ({ ...prev, orderNo: generateSuggestedOrderNo(prev.orderSource) }));
                }}
              >
                ↻ Generate New
              </button>
            </div>
            <span className="hint">
              Use the auto-generated number or type your own Order No (4–32 letters/numbers/hyphens). Customer can
              enter this exact Order No on the <strong>Custom Design</strong> page to view live progress &amp; receipt.
            </span>
          </div>
        </div>

        {/* Step 2: Customer Details */}
        <div className="external-creator-block">
          <div className="custom-info-card-title">2. Customer &amp; Delivery Details</div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="ext-name">Customer Full Name *</label>
              <input
                id="ext-name"
                type="text"
                className="input"
                required
                maxLength={50}
                placeholder="e.g. Bilal Ahmed"
                value={form.name}
                onChange={(e) => updateField("name", e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="ext-phone">Mobile Number *</label>
              <input
                id="ext-phone"
                type="tel"
                inputMode="tel"
                className="input"
                required
                placeholder="03001234567"
                value={form.phone}
                onChange={(e) => updateField("phone", e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="ext-email">Customer Email (Optional)</label>
              <input
                id="ext-email"
                type="email"
                className="input"
                placeholder="Leave blank if ordered on Facebook without email"
                value={form.email}
                onChange={(e) => updateField("email", e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="ext-province">Province *</label>
              <select
                id="ext-province"
                className="select"
                required
                value={form.province}
                onChange={(e) => updateField("province", e.target.value)}
              >
                {PROVINCES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ext-city">City *</label>
              <input
                id="ext-city"
                type="text"
                className="input"
                list="ext-province-cities"
                required
                placeholder={`City in ${form.province}`}
                value={form.city}
                onChange={(e) => updateField("city", e.target.value)}
              />
              <datalist id="ext-province-cities">
                {provinceCities.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div className="field">
              <label htmlFor="ext-address">Street Address (Optional)</label>
              <input
                id="ext-address"
                type="text"
                className="input"
                maxLength={240}
                placeholder="House / Street / Sector (printed on receipt)"
                value={form.deliveryAddress}
                onChange={(e) => updateField("deliveryAddress", e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Step 3: Product / Design Specs & Stage */}
        <div className="external-creator-block">
          <div className="custom-info-card-title">3. Product / Custom Design Details</div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="ext-title">Product / Custom Item Title *</label>
              <input
                id="ext-title"
                type="text"
                className="input"
                required
                maxLength={120}
                placeholder="e.g. Custom 5-Tier Metal Wall Bookshelf (Matte Black)"
                value={form.title}
                onChange={(e) => updateField("title", e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="ext-qty">Quantity</label>
              <input
                id="ext-qty"
                type="number"
                min="1"
                max="500"
                className="input"
                value={form.quantity}
                onChange={(e) => updateField("quantity", e.target.value)}
              />
            </div>
            <div className="field full">
              <label htmlFor="ext-stage">Initial Stage &amp; Payment Status</label>
              <select
                id="ext-stage"
                className="select"
                value={form.initialPaymentState}
                onChange={(e) => updateField("initialPaymentState", e.target.value)}
              >
                {INITIAL_PAYMENT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field full">
              <label htmlFor="ext-desc">Design Specifications / Dimensions / Customer Notes (Optional)</label>
              <textarea
                id="ext-desc"
                className="textarea"
                rows={2}
                placeholder="e.g. 6ft × 3ft × 12in, 18-gauge MS square pipe, matte black powder coat (copied from Facebook chat)"
                value={form.description}
                onChange={(e) => updateField("description", e.target.value)}
              />
            </div>
            <div className="field full">
              <label htmlFor="ext-photo-upload">Reference Photo from Facebook / Customer (Optional, up to 3)</label>
              <div style={{ display: "flex", gap: "0.65rem", alignItems: "center", flexWrap: "wrap" }}>
                <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer" }}>
                  {uploadingPhoto ? "Uploading…" : "+ Upload Reference Photo"}
                  <input
                    id="ext-photo-upload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={uploadReferencePhoto}
                    disabled={uploadingPhoto || referenceImgs.length >= 3}
                    style={{ display: "none" }}
                  />
                </label>
                {referenceImgs.map((url, idx) => (
                  <div key={url} className="payment-receipt-preview" style={{ padding: "0.35rem 0.55rem" }}>
                    <img
                      src={optimizeImageUrl(url, 120)}
                      alt={`External reference ${idx + 1}`}
                      style={{ width: 42, height: 42 }}
                    />
                    <button
                      type="button"
                      className="text-btn"
                      style={{ color: "var(--danger)", fontSize: "0.78rem" }}
                      onClick={() => setReferenceImgs((prev) => prev.filter((_, j) => j !== idx))}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Step 4: Full Customizable Official Receipt Editor */}
        <div className="receipt-builder" id="external-receipt-builder">
          <div className="receipt-builder-head">
            <div>
              <span className="eyebrow">4. Metal Canvas Original Receipt Editor</span>
              <h3 style={{ margin: "0.15rem 0 0", fontSize: "1.02rem" }}>
                Materials, Machinery / Electricity, Services &amp; City Shipping ({receipt.shippingCity || resolvedCityLabel})
              </h3>
            </div>
            <strong className="price" style={{ fontSize: "1.05rem" }}>
              Total: {formatPKR(receiptTotals.grandTotal)}
            </strong>
          </div>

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
                        No items yet — click <strong>+ Add Item</strong> or pick a quick-add item above.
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
                onClick={addCustomSection}
              >
                + Add Custom Section
              </button>
            </div>

            <div className="receipt-footer-grid">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="ext-rc-ship-city">Delivery City on Receipt</label>
                  <input
                    id="ext-rc-ship-city"
                    type="text"
                    className="input receipt-input"
                    value={receipt.shippingCity}
                    onChange={(e) => {
                      setCityTouchedManually(true);
                      setReceipt((r) => ({ ...r, shippingCity: e.target.value }));
                    }}
                  />
                </div>
                <div className="field">
                  <label htmlFor="ext-rc-ship-cost">
                    Shipping Cost for {receipt.shippingCity || resolvedCityLabel} (PKR)
                  </label>
                  <input
                    id="ext-rc-ship-cost"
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
                  <label htmlFor="ext-rc-discount">Workshop Discount (PKR, optional)</label>
                  <input
                    id="ext-rc-discount"
                    type="number"
                    min="0"
                    step="1"
                    className="input receipt-input"
                    value={receipt.discount}
                    onChange={(e) => setReceipt((r) => ({ ...r, discount: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="ext-rc-est">Estimated Crafting &amp; Delivery Time</label>
                  <input
                    id="ext-rc-est"
                    type="text"
                    className="input receipt-input"
                    placeholder="e.g. 5–7 working days"
                    value={receipt.estimatedDays}
                    onChange={(e) => setReceipt((r) => ({ ...r, estimatedDays: e.target.value }))}
                  />
                </div>
                <div className="field full">
                  <label htmlFor="ext-rc-note">Original Receipt Terms / Warranty Note</label>
                  <textarea
                    id="ext-rc-note"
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
                  <span>Shipping ({receipt.shippingCity || resolvedCityLabel})</span>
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
                {form.email.trim() && (
                  <label className="checkbox" style={{ marginTop: "0.65rem", fontSize: "0.82rem" }}>
                    <input
                      type="checkbox"
                      checked={form.sendEmail}
                      onChange={(e) => updateField("sendEmail", e.target.checked)}
                    />
                    <span>Email Official A4 PDF receipt to {form.email.trim()}</span>
                  </label>
                )}
                <div style={{ display: "grid", gap: "0.45rem", marginTop: "0.75rem" }}>
                  <button
                    type="submit"
                    className="btn btn-brass btn-sm btn-block"
                    id="save-external-order-receipt"
                    disabled={saving || uploadingPhoto || receiptTotals.grandTotal <= 0}
                  >
                    {saving
                      ? "Saving & Generating Receipt…"
                      : `Save ${orderSourceLabel(form.orderSource)} Order & Generate Receipt`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}
      </form>
    </section>
  );
}

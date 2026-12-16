// Pure shared engine for Metal Canvas Custom Order Official Receipts & Cost Breakdowns.
// Zero DB/server-only imports so Admin Editor, Customer Portal, Printable Receipt,
// Email Renderer, API validation, and Unit Tests all share one exact calculation source.

import { computeCustomPaymentSplit } from "./store.js";

export const RECEIPT_MARKER = "\n\n<!--MC_CUSTOM_RECEIPT_V1-->\n";

export const ORDER_SOURCES = [
  { id: "WEBSITE", label: "Website" },
  { id: "FACEBOOK", label: "Facebook" },
  { id: "INSTAGRAM", label: "Instagram" },
  { id: "PHONE", label: "Phone / Direct Call" },
  { id: "WALK_IN", label: "Workshop / Walk-in" },
  { id: "OTHER", label: "Other External" },
];

export const EXTERNAL_ORDER_SOURCES = ORDER_SOURCES.filter((s) => s.id !== "WEBSITE");

const VALID_ORDER_SOURCE_IDS = new Set(ORDER_SOURCES.map((s) => s.id));

export function sanitizeOrderSource(rawSource, fallback = "WEBSITE") {
  const clean = String(rawSource || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  if (VALID_ORDER_SOURCE_IDS.has(clean)) return clean;
  return VALID_ORDER_SOURCE_IDS.has(fallback) ? fallback : "WEBSITE";
}

export function orderSourceLabel(sourceId) {
  const id = sanitizeOrderSource(sourceId);
  return ORDER_SOURCES.find((s) => s.id === id)?.label || "Website";
}

export function getCustomOrderSource(request) {
  const { receipt } = splitAdminNotesAndReceipt(request?.adminNotes);
  return sanitizeOrderSource(receipt?.orderSource, "WEBSITE");
}

const SOURCE_PREFIX = {
  WEBSITE: "CR",
  FACEBOOK: "FB",
  INSTAGRAM: "IG",
  PHONE: "PH",
  WALK_IN: "WK",
  OTHER: "EXT",
};

/** Generates a clean default Order No based on channel, e.g. "FB-261216-A1B2". */
export function generateSuggestedOrderNo(orderSource = "FACEBOOK", now = new Date()) {
  const src = sanitizeOrderSource(orderSource, "FACEBOOK");
  const prefix = SOURCE_PREFIX[src] || "CR";
  const ymd = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const rand = Math.random().toString(16).slice(2, 6).toUpperCase().padEnd(4, "0");
  return `${prefix}-${ymd}-${rand}`;
}

/**
 * Validates and normalizes an optional custom Order No entered by Admin in the External Receipt Editor.
 * Empty input is allowed (caller auto-generates an Order No).
 */
export function validateExternalOrderNo(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return { ok: true, value: "", error: null };

  const normalized = trimmed
    .toUpperCase()
    .replace(/[\s_]+/g, "-")
    .replace(/-{2,}/g, "-");

  if (normalized.length < 4 || normalized.length > 32) {
    return {
      ok: false,
      value: "",
      error: "Order Number must be 4 to 32 characters (e.g. FB-1001 or CR-261216-A1B2).",
    };
  }
  if (!/^[A-Z0-9][A-Z0-9-]*[A-Z0-9]$/.test(normalized)) {
    return {
      ok: false,
      value: "",
      error: "Order Number may only use letters, numbers, and hyphens (e.g. FB-1001 or MC-2026-01).",
    };
  }
  return { ok: true, value: normalized, error: null };
}

export const WORKSHOP_QUICK_PRESETS = {
  materials: [
    { name: "Mild Steel (MS) Pipes / Square Tubes", unit: "ft", qty: 10, unitPrice: 180 },
    { name: "Welding Rods / Electrodes", unit: "pkt", qty: 1, unitPrice: 650 },
    { name: "Primer, Paint & Coating", unit: "ltr", qty: 1, unitPrice: 1400 },
    { name: "Paint Thinner & Anti-Rust Oil", unit: "ltr", qty: 1, unitPrice: 550 },
    { name: "Cutting Discs", unit: "pcs", qty: 3, unitPrice: 180 },
    { name: "Grinding & Flap Discs", unit: "pcs", qty: 2, unitPrice: 260 },
    { name: "MS Sheet / Flat Bar / Angle Iron", unit: "kg", qty: 5, unitPrice: 360 },
    { name: "Solid Wood / Glass / Hardware", unit: "pcs", qty: 1, unitPrice: 1500 },
  ],
  machinery: [
    { name: "Electricity / Power Cost", unit: "hrs", qty: 3, unitPrice: 250 },
    { name: "Welding & Cutting Machine Usage", unit: "hrs", qty: 3, unitPrice: 300 },
    { name: "CNC / Laser Cutting Cost", unit: "job", qty: 1, unitPrice: 1200 },
    { name: "Workshop Local Transport / Pickup", unit: "trip", qty: 1, unitPrice: 600 },
    { name: "Protective Foam & Box Packaging", unit: "set", qty: 1, unitPrice: 500 },
  ],
  services: [
    { name: "Fabrication, Cutting & Welding Labor", unit: "job", qty: 1, unitPrice: 2500 },
    { name: "Grinding, Polishing & Finishing Labor", unit: "job", qty: 1, unitPrice: 1200 },
    { name: "Custom Design & CAD Proofing", unit: "job", qty: 1, unitPrice: 500 },
    { name: "Workshop Service Charges", unit: "job", qty: 1, unitPrice: 1500 },
  ],
};

export function createDefaultCustomReceipt({
  requestNo = "",
  city = "",
  orderSource = "WEBSITE",
  deliveryAddress = "",
} = {}) {
  const cleanReqNo = String(requestNo || "").trim();
  const cleanCity = String(city || "").trim();
  return {
    version: 1,
    receiptNo: cleanReqNo ? `MCR-${cleanReqNo.replace(/^CR-/i, "")}` : "MCR-CUSTOM",
    issuedAt: new Date().toISOString(),
    orderSource: sanitizeOrderSource(orderSource, "WEBSITE"),
    deliveryAddress: String(deliveryAddress || "").trim().slice(0, 240),
    shippingCity: cleanCity,
    shippingCost: 0,
    discount: 0,
    estimatedDays: "5–7 working days",
    receiptNote:
      "Official Metal Canvas workshop receipt. 1-year rust-proof finish warranty. Mandatory 60% advance starts workshop crafting; remaining 40% is payable when ready.",
    sections: [
      {
        id: "materials",
        title: "Materials & Consumables",
        items: [
          { id: "mat-1", name: "Mild Steel (MS) Pipes / Square Tubes", unit: "ft", qty: 0, unitPrice: 0 },
          { id: "mat-2", name: "Welding Rods, Cutting & Grinding Discs", unit: "set", qty: 0, unitPrice: 0 },
          { id: "mat-3", name: "Paint, Primer & Thinner / Oil", unit: "set", qty: 0, unitPrice: 0 },
        ],
      },
      {
        id: "machinery",
        title: "Machinery, Electricity & Workshop Expenses",
        items: [
          { id: "mac-1", name: "Electricity & Welding Machine Cost", unit: "job", qty: 0, unitPrice: 0 },
          { id: "mac-2", name: "Material Transport & Packaging", unit: "job", qty: 0, unitPrice: 0 },
        ],
      },
      {
        id: "services",
        title: "Fabrication & Workshop Service Charges",
        items: [
          { id: "srv-1", name: "Craftsmanship, Welding & Finishing Services", unit: "job", qty: 1, unitPrice: 0 },
        ],
      },
    ],
  };
}

function clampNonNegativeNum(val, { allowDecimal = false, max = 50_000_000 } = {}) {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  const clamped = Math.min(max, n);
  return allowDecimal ? Math.round(clamped * 100) / 100 : Math.round(clamped);
}

/**
 * Sanitizes a raw receipt payload from the Admin editor or DB.
 * Drops empty-named or 0-price-and-0-qty blank template rows when `dropEmptyRows` is true (on save),
 * while preserving editable rows when `dropEmptyRows` is false (in live editor).
 */
export function sanitizeCustomReceipt(
  raw,
  { requestNo = "", fallbackCity = "", dropEmptyRows = true } = {}
) {
  if (!raw || typeof raw !== "object") return null;

  const cleanReqNo = String(requestNo || "").trim();
  const defaultReceiptNo = cleanReqNo ? `MCR-${cleanReqNo.replace(/^CR-/i, "")}` : "MCR-CUSTOM";
  const receiptNo = String(raw.receiptNo || defaultReceiptNo).trim().slice(0, 48) || defaultReceiptNo;
  const issuedAt =
    typeof raw.issuedAt === "string" && !Number.isNaN(Date.parse(raw.issuedAt))
      ? raw.issuedAt
      : new Date().toISOString();

  const orderSource = sanitizeOrderSource(raw.orderSource, "WEBSITE");
  const deliveryAddress = String(raw.deliveryAddress ?? "").trim().slice(0, 240);
  const shippingCity = String(raw.shippingCity ?? fallbackCity ?? "").trim().slice(0, 100);
  const shippingCost = clampNonNegativeNum(raw.shippingCost, { allowDecimal: false, max: 5_000_000 });
  const rawDiscount = clampNonNegativeNum(raw.discount, { allowDecimal: false, max: 50_000_000 });
  const estimatedDays = String(raw.estimatedDays ?? "").trim().slice(0, 80);
  const receiptNote = String(raw.receiptNote ?? "").trim().slice(0, 600);

  const rawSections = Array.isArray(raw.sections) ? raw.sections.slice(0, 15) : [];
  const sections = [];

  for (let sIdx = 0; sIdx < rawSections.length; sIdx++) {
    const sec = rawSections[sIdx];
    if (!sec || typeof sec !== "object") continue;
    const title = String(sec.title || "").trim().slice(0, 100) || `Expense Section ${sIdx + 1}`;
    const id = String(sec.id || `sec-${sIdx + 1}`)
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, "")
      .slice(0, 40) || `sec-${sIdx + 1}`;
    const rawItems = Array.isArray(sec.items) ? sec.items.slice(0, 40) : [];
    const items = [];

    for (let iIdx = 0; iIdx < rawItems.length; iIdx++) {
      const it = rawItems[iIdx];
      if (!it || typeof it !== "object") continue;
      const name = String(it.name || "").trim().slice(0, 140);
      const unit = String(it.unit || "").trim().slice(0, 24);
      const qty = clampNonNegativeNum(it.qty, { allowDecimal: true, max: 100_000 });
      const unitPrice = clampNonNegativeNum(it.unitPrice, { allowDecimal: false, max: 50_000_000 });
      const lineTotal = Math.round(qty * unitPrice);

      if (dropEmptyRows && (!name || (qty === 0 && unitPrice === 0))) {
        continue;
      }
      items.push({
        id: String(it.id || `${id}-item-${iIdx + 1}`).slice(0, 40),
        name,
        unit,
        qty,
        unitPrice,
        lineTotal,
      });
    }

    if (dropEmptyRows && items.length === 0) continue;
    sections.push({ id, title, items });
  }

  const itemsSubtotal = sections.reduce(
    (sum, s) => sum + s.items.reduce((s2, it) => s2 + Math.round(it.qty * it.unitPrice), 0),
    0
  );
  const discount = Math.min(rawDiscount, itemsSubtotal + shippingCost);

  return {
    version: 1,
    receiptNo,
    issuedAt,
    orderSource,
    deliveryAddress,
    shippingCity,
    shippingCost,
    discount,
    estimatedDays,
    receiptNote,
    sections,
  };
}

/** Computes exact section subtotals, items subtotal, shipping, discount, grand total, and 60%/40% split. */
export function calculateCustomReceiptTotals(receipt) {
  const sections = Array.isArray(receipt?.sections) ? receipt.sections : [];
  const sectionTotals = sections.map((sec) => {
    const items = (Array.isArray(sec.items) ? sec.items : []).map((it) => {
      const qty = clampNonNegativeNum(it.qty, { allowDecimal: true, max: 100_000 });
      const unitPrice = clampNonNegativeNum(it.unitPrice, { allowDecimal: false, max: 50_000_000 });
      const lineTotal = Math.round(qty * unitPrice);
      return { ...it, qty, unitPrice, lineTotal };
    });
    const subtotal = items.reduce((s, it) => s + it.lineTotal, 0);
    return { ...sec, items, subtotal };
  });

  const itemsSubtotal = sectionTotals.reduce((s, sec) => s + sec.subtotal, 0);
  const shippingCost = clampNonNegativeNum(receipt?.shippingCost, { allowDecimal: false, max: 5_000_000 });
  const rawDiscount = clampNonNegativeNum(receipt?.discount, { allowDecimal: false, max: 50_000_000 });
  const discount = Math.min(rawDiscount, itemsSubtotal + shippingCost);
  const grandTotal = Math.max(0, itemsSubtotal + shippingCost - discount);
  const split = computeCustomPaymentSplit(grandTotal);
  const totalItemCount = sectionTotals.reduce((s, sec) => s + sec.items.length, 0);

  return {
    sections: sectionTotals,
    itemsSubtotal,
    shippingCost,
    discount,
    grandTotal,
    advanceAmount: split.advanceAmount,
    balanceAmount: split.balanceAmount,
    totalItemCount,
  };
}

/**
 * Losslessly encodes plain workshop notes + structured Official Receipt JSON inside CustomRequest.adminNotes
 * so existing PostgreSQL tables require zero downtime or schema migrations.
 */
export function composeAdminNotesWithReceipt(plainNotes, receipt) {
  const cleanNotes = String(plainNotes || "").trim();
  const hasReceipt =
    receipt &&
    typeof receipt === "object" &&
    ((Array.isArray(receipt.sections) && receipt.sections.some((s) => Array.isArray(s.items) && s.items.length > 0)) ||
      Number(receipt.shippingCost || 0) > 0);
  if (!hasReceipt) {
    return cleanNotes || null;
  }
  const serialized = JSON.stringify(receipt);
  return `${cleanNotes}${RECEIPT_MARKER}${serialized}`;
}

/** Splits stored CustomRequest.adminNotes into clean user-visible workshop `notes` and structured `receipt`. */
export function splitAdminNotesAndReceipt(rawAdminNotes) {
  const raw = String(rawAdminNotes || "");
  if (!raw) return { notes: "", receipt: null };
  const idx = raw.indexOf(RECEIPT_MARKER);
  if (idx === -1) {
    return { notes: raw.trim(), receipt: null };
  }
  const notes = raw.slice(0, idx).trim();
  const jsonPart = raw.slice(idx + RECEIPT_MARKER.length).trim();
  try {
    const parsed = JSON.parse(jsonPart);
    if (parsed && typeof parsed === "object" && Array.isArray(parsed.sections)) {
      return { notes, receipt: parsed };
    }
  } catch {}
  return { notes, receipt: null };
}

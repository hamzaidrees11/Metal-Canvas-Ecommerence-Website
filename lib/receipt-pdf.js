// Official Metal Canvas A4 PDF Generators for:
// 1. Custom Design Original Workshop Receipts & Order Summaries (Materials, Machinery/Electricity, Services, City Shipping, 60/40 Ledger)
// 2. Ready-Made Store Order Official Invoices
// Uses the zero-dependency ISO 32000-1 PdfDocument engine (safe in Next.js Turbopack, Heroku & Node.js).

import { A4_HEIGHT, A4_WIDTH, PdfDocument, sanitizePdfText, wrapPdfText } from "./pdf-builder.js";
import {
  calculateCustomReceiptTotals,
  orderSourceLabel,
  sanitizeOrderSource,
  splitAdminNotesAndReceipt,
} from "./custom-receipt.js";
import { getCustomStageProgress } from "./custom-stages.js";
import { parseBankPaymentRef } from "./payment-validation.js";
import {
  DEFAULT_STORE,
  customPaymentStatusLabel,
  customStatusLabel,
  formatPKR,
  paymentLabel,
  splitCustomBrief,
} from "./store.js";

// Metal Canvas brand palette (RGB 0..1)
const C_INK = [0.09, 0.086, 0.078];
const C_INK_SOFT = [0.27, 0.255, 0.235];
const C_MUTED = [0.46, 0.43, 0.39];
const C_BRASS = [0.71, 0.545, 0.278];
const C_BRASS_DARK = [0.56, 0.4, 0.16];
const C_BRASS_LIGHT = [0.91, 0.81, 0.62];
const C_WHITE = [1, 1, 1];
const C_SURFACE = [0.985, 0.978, 0.966];
const C_ZEBRA = [0.962, 0.948, 0.922];
const C_LINE = [0.87, 0.84, 0.79];
const C_OK = [0.13, 0.48, 0.26];
const C_WARN = [0.68, 0.42, 0.08];
const C_DANGER = [0.68, 0.16, 0.16];

const MARGIN = 36;
const CONTENT_W = A4_WIDTH - MARGIN * 2; // 523.28pt
const FOOTER_LIMIT_Y = A4_HEIGHT - 52;

function fmtPdfDate(value) {
  if (!value) return "-";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-PK", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Karachi",
  });
}

function fmtPdfDateTime(value) {
  if (!value) return "-";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("en-PK", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Karachi",
  });
}

function formatPdfPaymentDetail(rawRef) {
  const { summary, receiptUrl } = parseBankPaymentRef(rawRef);
  if (summary && receiptUrl) return `${summary} (Receipt Attached)`;
  if (receiptUrl) return "Receipt Attached";
  return summary;
}

function cleanFileSlug(raw, fallback = "document") {
  const s = String(raw || fallback)
    .replace(/[^a-z0-9-_]/gi, "")
    .slice(0, 48);
  return s || fallback;
}

export function customReceiptPdfFilename(request = {}) {
  const ref = cleanFileSlug(request?.requestNo || request?.id || "custom", "custom");
  const { receipt } = splitAdminNotesAndReceipt(request?.adminNotes);
  return receipt ? `MetalCanvas-Original-Receipt-${ref}.pdf` : `MetalCanvas-Custom-Order-${ref}.pdf`;
}

export function orderInvoicePdfFilename(order = {}) {
  const ref = cleanFileSlug(order?.orderNo || order?.id || "order", "order");
  return `MetalCanvas-Invoice-${ref}.pdf`;
}

function addPageFooters(doc, { storeName, refLabel, generatedAt }) {
  const totalPages = doc.pages.length;
  for (let i = 0; i < totalPages; i += 1) {
    doc.setPage(i);
    const fy = A4_HEIGHT - 34;
    doc.line(MARGIN, fy - 6, A4_WIDTH - MARGIN, fy - 6, { color: C_LINE, lineWidth: 0.6 });
    doc.text(
      `${storeName} Official Document  |  ${refLabel}  |  Generated: ${fmtPdfDateTime(generatedAt)}`,
      MARGIN,
      fy,
      { size: 7.4, color: C_MUTED, maxWidth: CONTENT_W - 80 }
    );
    doc.text(`Page ${i + 1} of ${totalPages}`, A4_WIDTH - MARGIN, fy, {
      size: 7.5,
      bold: true,
      color: C_INK_SOFT,
      align: "right",
    });
  }
}

/**
 * Generates a complete, printable multi-page A4 PDF Buffer for a Custom Design Order:
 * - Official Metal Canvas ORIGINAL WORKSHOP RECEIPT header (no courier tracking IDs)
 * - Customer details, Fabrication summary, Stage progress & Design brief
 * - Full itemized cost sections (Materials, Machinery/Electricity, Services, Custom sections)
 * - City-based Delivery Cost, optional Discount & Grand Total
 * - Complete 60% Mandatory Advance / 40% Final Balance ledger & Workshop notes
 */
export function generateCustomReceiptPdf({ request = {}, settings = DEFAULT_STORE, generatedAt = new Date() }) {
  const storeName = settings?.storeName || DEFAULT_STORE.storeName;
  const storeCity = settings?.city || DEFAULT_STORE.city;
  const storePhone = settings?.phone || DEFAULT_STORE.phone;
  const storeEmail = settings?.email || DEFAULT_STORE.email;

  const { notes: plainNotes, receipt } = splitAdminNotesAndReceipt(request?.adminNotes);
  const receiptTotals = receipt ? calculateCustomReceiptTotals(receipt) : null;
  const brief = splitCustomBrief(request?.description);
  const stage = getCustomStageProgress({
    ...request,
    quotedPrice: receiptTotals?.grandTotal || request?.quotedPrice || 0,
  });
  const { pay } = stage;

  const docBadge = receipt ? "ORIGINAL WORKSHOP RECEIPT" : "CUSTOM DESIGN ORDER SUMMARY";
  const receiptNo = receipt?.receiptNo || `MCR-${request?.requestNo || ""}`;
  const deliveryCity = receipt?.shippingCity || request?.city || "Pakistan";

  const doc = new PdfDocument({
    width: A4_WIDTH,
    height: A4_HEIGHT,
    title: `${storeName} - ${docBadge} (${request?.requestNo || "Custom"})`,
    author: storeName,
    creator: `${storeName} Workshop Receipt System`,
  });

  doc.newPage();

  // 1. Official Charcoal + Brass Header Banner
  const headerH = 82;
  doc.rect(0, 0, A4_WIDTH, headerH, { fill: C_INK });
  doc.rect(0, headerH, A4_WIDTH, 3.5, { fill: C_BRASS });

  doc.text(storeName.toUpperCase(), MARGIN, 15, { size: 17, bold: true, color: C_WHITE });
  doc.text(docBadge, MARGIN, 37, { size: 9.5, bold: true, color: C_BRASS_LIGHT });
  doc.text(`${storeCity}  |  ${storePhone}  |  ${storeEmail}`, MARGIN, 54, {
    size: 7.8,
    color: [0.78, 0.75, 0.7],
    maxWidth: 300,
  });
  doc.text("www.metalcanvas.me", MARGIN, 66, { size: 7.6, color: C_BRASS_LIGHT });

  // Right-side official receipt metadata
  doc.text(receipt ? "RECEIPT NUMBER" : "REQUEST NUMBER", A4_WIDTH - MARGIN, 15, {
    size: 7.2,
    bold: true,
    color: C_BRASS_LIGHT,
    align: "right",
  });
  doc.text(receipt ? receiptNo : request?.requestNo || "-", A4_WIDTH - MARGIN, 26, {
    size: 11,
    bold: true,
    color: C_WHITE,
    align: "right",
  });
  doc.text(`Order Ref: ${request?.requestNo || "-"}`, A4_WIDTH - MARGIN, 42, {
    size: 8,
    color: [0.82, 0.79, 0.74],
    align: "right",
  });
  doc.text(`Issued: ${fmtPdfDate(receipt?.issuedAt || request?.updatedAt || request?.createdAt || generatedAt)}`, A4_WIDTH - MARGIN, 54, {
    size: 8,
    color: [0.82, 0.79, 0.74],
    align: "right",
  });
  const stageShort = stage.isDeclined
    ? "Stage: Declined / Closed"
    : `Stage ${stage.stepIndex + 1} of ${stage.totalSteps}: ${customStatusLabel(request?.status)}`;
  doc.text(stageShort, A4_WIDTH - MARGIN, 66, {
    size: 7.8,
    bold: true,
    color: C_BRASS_LIGHT,
    align: "right",
  });

  let y = headerH + 16;

  const ensureSpace = (neededHeight, onNewPage = null) => {
    if (y + neededHeight <= FOOTER_LIMIT_Y) return;
    doc.newPage();
    doc.rect(0, 0, A4_WIDTH, 30, { fill: C_INK });
    doc.rect(0, 30, A4_WIDTH, 2, { fill: C_BRASS });
    doc.text(`${storeName.toUpperCase()} - ${docBadge}`, MARGIN, 10, {
      size: 8.8,
      bold: true,
      color: C_WHITE,
    });
    doc.text(`Ref: ${request?.requestNo || "-"}`, A4_WIDTH - MARGIN, 10, {
      size: 8.4,
      color: C_BRASS_LIGHT,
      align: "right",
    });
    y = 44;
    if (onNewPage) onNewPage();
  };

  // 2. Customer Details & Custom Fabrication Summary (2-column box)
  const colGap = 12;
  const halfW = (CONTENT_W - colGap) / 2;
  const leftX = MARGIN;
  const rightX = MARGIN + halfW + colGap;

  const productLines = wrapPdfText(request?.itemType || "Custom Metal Fabrication", halfW - 18, 9.5, true, 2);
  const orderSource = sanitizeOrderSource(receipt?.orderSource, "WEBSITE");
  const deliveryAddress = String(receipt?.deliveryAddress || "").trim();
  const hasCustomerEmail = Boolean(request?.email && String(request.email).trim());
  const leftLineCount = 2 + (hasCustomerEmail ? 1 : 0) + (deliveryAddress ? 1 : 0);
  const rightLineCount = productLines.length + 2 + (receipt?.estimatedDays ? 1 : 0) + (orderSource !== "WEBSITE" ? 1 : 0);
  const infoBoxH = Math.max(84, 34 + Math.max(leftLineCount, rightLineCount) * 12.5);

  doc.rect(leftX, y, halfW, infoBoxH, { fill: C_SURFACE, stroke: C_LINE, lineWidth: 0.7 });
  doc.text("CUSTOMER DETAILS", leftX + 9, y + 8, { size: 7.3, bold: true, color: C_BRASS_DARK });
  doc.text(request?.name || "-", leftX + 9, y + 21, { size: 10, bold: true, color: C_INK, maxWidth: halfW - 18 });
  let lY = y + 36;
  doc.text(`Mobile: ${request?.phone || "-"}`, leftX + 9, lY, { size: 8.4, color: C_INK_SOFT, maxWidth: halfW - 18 });
  lY += 12.5;
  if (hasCustomerEmail) {
    doc.text(`Email: ${request.email}`, leftX + 9, lY, { size: 8.4, color: C_INK_SOFT, maxWidth: halfW - 18 });
    lY += 12.5;
  }
  if (deliveryAddress) {
    doc.text(`Address: ${deliveryAddress}`, leftX + 9, lY, { size: 8.2, color: C_INK_SOFT, maxWidth: halfW - 18 });
    lY += 12.5;
  }
  doc.text(`Delivery City: ${deliveryCity}`, leftX + 9, lY, { size: 8.4, bold: true, color: C_INK, maxWidth: halfW - 18 });

  doc.rect(rightX, y, halfW, infoBoxH, { fill: C_SURFACE, stroke: C_LINE, lineWidth: 0.7 });
  doc.text("CUSTOM FABRICATION SUMMARY", rightX + 9, y + 8, { size: 7.3, bold: true, color: C_BRASS_DARK });
  productLines.forEach((ln, idx) => {
    doc.text(ln, rightX + 9, y + 21 + idx * 12, { size: 9.5, bold: true, color: C_INK, maxWidth: halfW - 18 });
  });
  let rY = y + 23 + productLines.length * 12;
  if (orderSource !== "WEBSITE") {
    doc.text(`Order Source: ${orderSourceLabel(orderSource)}`, rightX + 9, rY, {
      size: 8.2,
      bold: true,
      color: C_BRASS_DARK,
      maxWidth: halfW - 18,
    });
    rY += 12;
  }
  doc.text(`Order Status: ${customStatusLabel(request?.status)}`, rightX + 9, rY, {
    size: 8.2,
    bold: true,
    color: request?.status === "COMPLETED" ? C_OK : C_INK_SOFT,
    maxWidth: halfW - 18,
  });
  rY += 12;
  doc.text(`Payment: ${customPaymentStatusLabel(request?.paymentStatus)}`, rightX + 9, rY, {
    size: 8.2,
    color: pay.isBalancePaid ? C_OK : C_INK_SOFT,
    maxWidth: halfW - 18,
  });
  if (receipt?.estimatedDays) {
    rY += 12;
    doc.text(`Est. Crafting Time: ${receipt.estimatedDays}`, rightX + 9, rY, {
      size: 8.1,
      color: C_MUTED,
      maxWidth: halfW - 18,
    });
  }

  y += infoBoxH + 14;

  // 3. Design Brief & Specifications Box
  const briefParagraphs = String(brief.text || "")
    .split(/\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const briefWrapped = [];
  for (const para of briefParagraphs) {
    const lines = wrapPdfText(para, CONTENT_W - 20, 8.5, false, 12);
    briefWrapped.push(...lines);
  }
  if (briefWrapped.length === 0) briefWrapped.push("Custom fabrication per workshop specification.");

  const specBits = [];
  if (request?.dimensions) specBits.push(`Dimensions: ${request.dimensions}`);
  if (request?.finish) specBits.push(`Finish: ${request.finish}`);
  if (request?.quantity && request.quantity > 1) specBits.push(`Qty: ${request.quantity}`);

  const briefBoxLines = briefWrapped.slice(0, 14);
  const extraBriefH = (specBits.length > 0 ? 14 : 0) + (brief.referenceLink ? 14 : 0);
  const briefBoxH = 24 + briefBoxLines.length * 11.5 + extraBriefH + 6;

  ensureSpace(briefBoxH + 10);
  doc.rect(MARGIN, y, CONTENT_W, briefBoxH, { fill: C_WHITE, stroke: C_LINE, lineWidth: 0.7 });
  doc.text("DESIGN BRIEF & SPECIFICATIONS", MARGIN + 10, y + 8, { size: 7.4, bold: true, color: C_MUTED });
  let bY = y + 21;
  briefBoxLines.forEach((ln) => {
    doc.text(ln, MARGIN + 10, bY, { size: 8.5, color: C_INK_SOFT, maxWidth: CONTENT_W - 20 });
    bY += 11.5;
  });
  if (specBits.length > 0) {
    doc.text(specBits.join("   |   "), MARGIN + 10, bY + 2, {
      size: 8.1,
      bold: true,
      color: C_INK,
      maxWidth: CONTENT_W - 20,
    });
    bY += 14;
  }
  if (brief.referenceLink) {
    doc.text(`Reference Link: ${brief.referenceLink}`, MARGIN + 10, bY + 2, {
      size: 7.9,
      color: C_BRASS_DARK,
      maxWidth: CONTENT_W - 20,
    });
  }
  y += briefBoxH + 14;

  // 4. Itemized Workshop Cost Breakdown Sections (when Official Receipt exists)
  if (receipt && receiptTotals && receiptTotals.sections.length > 0) {
    ensureSpace(44);
    doc.text("ITEMIZED WORKSHOP COST BREAKDOWN", MARGIN, y, { size: 8.2, bold: true, color: C_INK });
    y += 14;

    const col = {
      item: MARGIN + 8,
      qtyRight: MARGIN + 345,
      rateRight: MARGIN + 430,
      amtRight: MARGIN + CONTENT_W - 8,
    };

    for (const sec of receiptTotals.sections) {
      const drawSecHeader = () => {
        doc.rect(MARGIN, y, CONTENT_W, 19, { fill: C_INK });
        doc.text(String(sec.title || "Workshop Expenses").toUpperCase(), col.item, y + 5.5, {
          size: 7.8,
          bold: true,
          color: C_WHITE,
          maxWidth: 360,
        });
        doc.text(`Subtotal: ${formatPKR(sec.subtotal)}`, col.amtRight, y + 5.5, {
          size: 7.8,
          bold: true,
          color: C_BRASS_LIGHT,
          align: "right",
        });
        y += 19;

        doc.rect(MARGIN, y, CONTENT_W, 17, { fill: C_ZEBRA, stroke: C_LINE, lineWidth: 0.4 });
        doc.text("Item / Material / Expense", col.item, y + 4.5, { size: 7.3, bold: true, color: C_MUTED });
        doc.text("Qty / Unit", col.qtyRight, y + 4.5, { size: 7.3, bold: true, color: C_MUTED, align: "right" });
        doc.text("Rate (PKR)", col.rateRight, y + 4.5, { size: 7.3, bold: true, color: C_MUTED, align: "right" });
        doc.text("Amount (PKR)", col.amtRight, y + 4.5, { size: 7.3, bold: true, color: C_MUTED, align: "right" });
        y += 17;
      };

      ensureSpace(56);
      drawSecHeader();

      sec.items.forEach((it, idx) => {
        const nameLines = wrapPdfText(it.name || "-", 260, 8.3, false, 2);
        const rowH = Math.max(19, 8 + nameLines.length * 10.5);
        ensureSpace(rowH + 4, drawSecHeader);

        if (idx % 2 === 1) {
          doc.rect(MARGIN, y, CONTENT_W, rowH, { fill: C_SURFACE });
        }
        doc.line(MARGIN, y + rowH, MARGIN + CONTENT_W, y + rowH, { color: C_LINE, lineWidth: 0.4 });

        nameLines.forEach((ln, li) => {
          doc.text(ln, col.item, y + 4.5 + li * 10, { size: 8.3, color: C_INK, maxWidth: 260 });
        });
        const qtyStr = `${it.qty}${it.unit ? ` ${it.unit}` : ""}`;
        doc.text(qtyStr, col.qtyRight, y + 5, { size: 8.2, color: C_INK_SOFT, align: "right" });
        doc.text(formatPKR(it.unitPrice), col.rateRight, y + 5, { size: 8.2, color: C_INK_SOFT, align: "right" });
        doc.text(formatPKR(it.lineTotal), col.amtRight, y + 5, { size: 8.3, bold: true, color: C_INK, align: "right" });
        y += rowH;
      });

      y += 10;
    }
  }

  // 5. Totals & 60% / 40% Payment Schedule Side-by-Side
  if (pay.total > 0 || (receipt && receiptTotals)) {
    const totalsBoxH = 120;
    ensureSpace(totalsBoxH + 14);

    // Left: 60% / 40% Payment Schedule & Status
    doc.rect(leftX, y, halfW, totalsBoxH, { fill: C_SURFACE, stroke: C_LINE, lineWidth: 0.7 });
    doc.text("PAYMENT SCHEDULE (60% ADVANCE / 40% BALANCE)", leftX + 9, y + 8, {
      size: 7.2,
      bold: true,
      color: C_BRASS_DARK,
    });

    const advState = pay.isAdvancePaid
      ? "PAID & VERIFIED"
      : pay.isAdvancePending
      ? "PENDING VERIFICATION"
      : "REQUIRED TO START";
    const advRefDetail = formatPdfPaymentDetail(request?.advancePaymentRef || request?.paymentRef);
    const advMethod = request?.advancePaymentMethod || request?.paymentMethod;

    doc.text("Stage 1: 60% Mandatory Advance", leftX + 9, y + 23, { size: 8.3, bold: true, color: C_INK });
    doc.text(formatPKR(pay.advanceAmount), leftX + halfW - 9, y + 23, {
      size: 8.5,
      bold: true,
      color: C_INK,
      align: "right",
    });
    doc.text(advState, leftX + 9, y + 35, {
      size: 7.4,
      bold: true,
      color: pay.isAdvancePaid ? C_OK : C_WARN,
    });
    if (advMethod || advRefDetail) {
      doc.text(
        `${advMethod ? paymentLabel(advMethod) : ""}${advRefDetail ? ` - ${advRefDetail}` : ""}`.trim(),
        leftX + 9,
        y + 46,
        { size: 7.2, color: C_MUTED, maxWidth: halfW - 18 }
      );
    }

    doc.line(leftX + 9, y + 60, leftX + halfW - 9, y + 60, { color: C_LINE, lineWidth: 0.5 });

    const balState = pay.isBalancePaid
      ? "100% PAID & VERIFIED"
      : pay.isBalancePending
      ? "PENDING VERIFICATION"
      : pay.requiresBalanceNow
      ? "PRODUCT READY - DUE NOW"
      : "DUE WHEN PRODUCT READY";
    doc.text("Stage 2: 40% Final Balance", leftX + 9, y + 67, { size: 8.3, bold: true, color: C_INK });
    doc.text(formatPKR(pay.balanceAmount), leftX + halfW - 9, y + 67, {
      size: 8.5,
      bold: true,
      color: C_INK,
      align: "right",
    });
    doc.text(balState, leftX + 9, y + 79, {
      size: 7.4,
      bold: true,
      color: pay.isBalancePaid ? C_OK : pay.requiresBalanceNow ? C_DANGER : C_MUTED,
    });
    const balRefDetail = formatPdfPaymentDetail(request?.balancePaymentRef);
    if (request?.balancePaymentMethod || balRefDetail) {
      doc.text(
        `${request?.balancePaymentMethod ? paymentLabel(request.balancePaymentMethod) : ""}${
          balRefDetail ? ` - ${balRefDetail}` : ""
        }`.trim(),
        leftX + 9,
        y + 90,
        { size: 7.2, color: C_MUTED, maxWidth: halfW - 18 }
      );
    }

    doc.text(`Paid So Far: ${formatPKR(pay.paidSoFar)}   |   Balance Due: ${formatPKR(pay.remainingDue)}`, leftX + 9, y + 104, {
      size: 7.5,
      bold: true,
      color: C_INK_SOFT,
      maxWidth: halfW - 18,
    });

    // Right: Official Receipt Totals
    doc.rect(rightX, y, halfW, totalsBoxH, { fill: C_WHITE, stroke: C_BRASS, lineWidth: 0.9 });
    doc.text("OFFICIAL RECEIPT TOTALS", rightX + 9, y + 8, { size: 7.2, bold: true, color: C_BRASS_DARK });

    let tY = y + 24;
    if (receipt && receiptTotals) {
      doc.text("Materials, Machinery & Services", rightX + 9, tY, { size: 8.2, color: C_INK_SOFT });
      doc.text(formatPKR(receiptTotals.itemsSubtotal), rightX + halfW - 9, tY, {
        size: 8.2,
        bold: true,
        color: C_INK,
        align: "right",
      });
      tY += 15;

      doc.text(`Delivery / Shipping (${deliveryCity})`, rightX + 9, tY, { size: 8.2, color: C_INK_SOFT, maxWidth: 165 });
      doc.text(receiptTotals.shippingCost === 0 ? "Free" : formatPKR(receiptTotals.shippingCost), rightX + halfW - 9, tY, {
        size: 8.2,
        bold: true,
        color: C_INK,
        align: "right",
      });
      tY += 15;

      if (receiptTotals.discount > 0) {
        doc.text("Workshop Discount", rightX + 9, tY, { size: 8.2, color: C_OK });
        doc.text(`-${formatPKR(receiptTotals.discount)}`, rightX + halfW - 9, tY, {
          size: 8.2,
          bold: true,
          color: C_OK,
          align: "right",
        });
        tY += 15;
      }
    } else {
      doc.text("Custom Fabrication Quote", rightX + 9, tY, { size: 8.2, color: C_INK_SOFT });
      doc.text(formatPKR(pay.total), rightX + halfW - 9, tY, {
        size: 8.2,
        bold: true,
        color: C_INK,
        align: "right",
      });
      tY += 18;
    }

    const gtY = y + totalsBoxH - 36;
    doc.rect(rightX + 6, gtY, halfW - 12, 28, { fill: C_ZEBRA, stroke: C_BRASS, lineWidth: 0.7 });
    doc.text("GRAND TOTAL (PKR)", rightX + 12, gtY + 9, { size: 8.5, bold: true, color: C_INK });
    doc.text(formatPKR(receiptTotals?.grandTotal || pay.total), rightX + halfW - 12, gtY + 7.5, {
      size: 11.5,
      bold: true,
      color: C_INK,
      align: "right",
    });

    y += totalsBoxH + 14;
  }

  // 6. Workshop Notes & Terms Box
  const noteParts = [];
  if (plainNotes) noteParts.push(`Workshop Note: ${plainNotes}`);
  if (receipt?.receiptNote) noteParts.push(`Terms & Warranty: ${receipt.receiptNote}`);
  if (noteParts.length === 0) {
    noteParts.push(
      "Policy: A mandatory 60% advance starts fabrication in our workshop; the remaining 40% balance is due when your custom product is ready prior to delivery."
    );
  }
  const noteLines = [];
  for (const np of noteParts) {
    noteLines.push(...wrapPdfText(np, CONTENT_W - 20, 8, false, 6));
  }
  const noteBoxH = 18 + noteLines.length * 10.5 + 8;
  ensureSpace(noteBoxH + 8);
  doc.rect(MARGIN, y, CONTENT_W, noteBoxH, { fill: C_SURFACE, stroke: C_LINE, lineWidth: 0.6 });
  let nY = y + 10;
  noteLines.forEach((ln) => {
    doc.text(ln, MARGIN + 10, nY, { size: 8, color: C_INK_SOFT, maxWidth: CONTENT_W - 20 });
    nY += 10.5;
  });

  addPageFooters(doc, {
    storeName,
    refLabel: `${receipt ? receiptNo : request?.requestNo || "Custom Order"}`,
    generatedAt,
  });

  return doc.finalize({ createdAt: generatedAt });
}

/**
 * Generates a complete, printable multi-page A4 PDF Buffer for a Ready-Made Store Order Invoice.
 */
export function generateOrderInvoicePdf({ order = {}, settings = DEFAULT_STORE, generatedAt = new Date() }) {
  const storeName = settings?.storeName || DEFAULT_STORE.storeName;
  const storeCity = settings?.city || DEFAULT_STORE.city;
  const storePhone = settings?.phone || DEFAULT_STORE.phone;
  const storeEmail = settings?.email || DEFAULT_STORE.email;
  const items = Array.isArray(order?.items) ? order.items : [];

  const doc = new PdfDocument({
    width: A4_WIDTH,
    height: A4_HEIGHT,
    title: `${storeName} - Official Invoice (${order?.orderNo || "Order"})`,
    author: storeName,
    creator: `${storeName} Order Invoice System`,
  });

  doc.newPage();

  // 1. Header Banner
  const headerH = 80;
  doc.rect(0, 0, A4_WIDTH, headerH, { fill: C_INK });
  doc.rect(0, headerH, A4_WIDTH, 3.5, { fill: C_BRASS });

  doc.text(storeName.toUpperCase(), MARGIN, 15, { size: 17, bold: true, color: C_WHITE });
  doc.text("ORIGINAL ORDER INVOICE & RECEIPT", MARGIN, 37, { size: 9.5, bold: true, color: C_BRASS_LIGHT });
  doc.text(`${storeCity}  |  ${storePhone}  |  ${storeEmail}`, MARGIN, 54, {
    size: 7.8,
    color: [0.78, 0.75, 0.7],
    maxWidth: 300,
  });
  doc.text("www.metalcanvas.me", MARGIN, 65, { size: 7.6, color: C_BRASS_LIGHT });

  doc.text("ORDER NUMBER", A4_WIDTH - MARGIN, 15, { size: 7.2, bold: true, color: C_BRASS_LIGHT, align: "right" });
  doc.text(order?.orderNo || "-", A4_WIDTH - MARGIN, 26, { size: 11.5, bold: true, color: C_WHITE, align: "right" });
  doc.text(`Order Date: ${fmtPdfDate(order?.createdAt || generatedAt)}`, A4_WIDTH - MARGIN, 43, {
    size: 8,
    color: [0.82, 0.79, 0.74],
    align: "right",
  });
  doc.text(`Status: ${order?.status || "PENDING"}  |  ${String(order?.paymentStatus || "UNPAID").replace("_", " ")}`, A4_WIDTH - MARGIN, 56, {
    size: 7.8,
    bold: true,
    color: C_BRASS_LIGHT,
    align: "right",
  });

  let y = headerH + 16;

  const ensureSpace = (neededHeight, onNewPage = null) => {
    if (y + neededHeight <= FOOTER_LIMIT_Y) return;
    doc.newPage();
    doc.rect(0, 0, A4_WIDTH, 30, { fill: C_INK });
    doc.rect(0, 30, A4_WIDTH, 2, { fill: C_BRASS });
    doc.text(`${storeName.toUpperCase()} - ORIGINAL INVOICE`, MARGIN, 10, {
      size: 8.8,
      bold: true,
      color: C_WHITE,
    });
    doc.text(`Order: ${order?.orderNo || "-"}`, A4_WIDTH - MARGIN, 10, {
      size: 8.4,
      color: C_BRASS_LIGHT,
      align: "right",
    });
    y = 44;
    if (onNewPage) onNewPage();
  };

  // 2. Customer Delivery & Payment Info
  const colGap = 12;
  const halfW = (CONTENT_W - colGap) / 2;
  const leftX = MARGIN;
  const rightX = MARGIN + halfW + colGap;

  const addrLines = wrapPdfText(
    `${order?.address || ""}, ${order?.city || ""}, ${order?.province || ""}`.replace(/^,\s*/, ""),
    halfW - 18,
    8.2,
    false,
    3
  );
  const boxH = Math.max(88, 60 + addrLines.length * 11);

  doc.rect(leftX, y, halfW, boxH, { fill: C_SURFACE, stroke: C_LINE, lineWidth: 0.7 });
  doc.text("BILL & DELIVER TO", leftX + 9, y + 8, { size: 7.3, bold: true, color: C_BRASS_DARK });
  doc.text(order?.name || "-", leftX + 9, y + 21, { size: 10, bold: true, color: C_INK, maxWidth: halfW - 18 });
  doc.text(`Mobile: ${order?.phone || "-"}`, leftX + 9, y + 35, { size: 8.2, color: C_INK_SOFT, maxWidth: halfW - 18 });
  doc.text(`Email: ${order?.email || "-"}`, leftX + 9, y + 47, { size: 8.2, color: C_INK_SOFT, maxWidth: halfW - 18 });
  addrLines.forEach((ln, idx) => {
    doc.text(ln, leftX + 9, y + 60 + idx * 11, { size: 8.1, color: C_INK, maxWidth: halfW - 18 });
  });

  doc.rect(rightX, y, halfW, boxH, { fill: C_SURFACE, stroke: C_LINE, lineWidth: 0.7 });
  doc.text("PAYMENT & DISPATCH DETAILS", rightX + 9, y + 8, { size: 7.3, bold: true, color: C_BRASS_DARK });
  const cardExtra = order?.cardLast4 ? ` (${order?.cardBrand || "Card"} **** ${order.cardLast4})` : "";
  doc.text(`Method: ${paymentLabel(order?.paymentMethod)}${cardExtra}`, rightX + 9, y + 22, {
    size: 8.4,
    bold: true,
    color: C_INK,
    maxWidth: halfW - 18,
  });
  doc.text(`Payment Status: ${String(order?.paymentStatus || "UNPAID").replace("_", " ")}`, rightX + 9, y + 36, {
    size: 8.3,
    bold: true,
    color: order?.paymentStatus === "PAID" ? C_OK : C_WARN,
    maxWidth: halfW - 18,
  });
  doc.text(`Order Status: ${order?.status || "PENDING"}`, rightX + 9, y + 49, {
    size: 8.3,
    color: order?.status === "CANCELLED" ? C_DANGER : C_INK_SOFT,
    maxWidth: halfW - 18,
  });
  const orderPayDetail = formatPdfPaymentDetail(order?.paymentRef);
  if (orderPayDetail) {
    doc.text(`Payment Info: ${orderPayDetail}`, rightX + 9, y + 62, {
      size: 7.9,
      color: C_MUTED,
      maxWidth: halfW - 18,
    });
  }
  if (order?.trackingNo) {
    doc.text(`Dispatch: ${order?.courier || "Courier"} #${order.trackingNo}`, rightX + 9, y + 74, {
      size: 8.1,
      bold: true,
      color: C_BRASS_DARK,
      maxWidth: halfW - 18,
    });
  }

  y += boxH + 16;

  // 3. Itemized Products Table
  const col = {
    num: MARGIN + 8,
    item: MARGIN + 28,
    qtyRight: MARGIN + 355,
    rateRight: MARGIN + 432,
    amtRight: MARGIN + CONTENT_W - 8,
  };

  const drawItemsHeader = () => {
    doc.rect(MARGIN, y, CONTENT_W, 20, { fill: C_INK });
    doc.text("#", col.num, y + 6, { size: 7.6, bold: true, color: C_WHITE });
    doc.text("Product / Specification", col.item, y + 6, { size: 7.6, bold: true, color: C_WHITE });
    doc.text("Qty", col.qtyRight, y + 6, { size: 7.6, bold: true, color: C_WHITE, align: "right" });
    doc.text("Unit Price", col.rateRight, y + 6, { size: 7.6, bold: true, color: C_WHITE, align: "right" });
    doc.text("Line Total", col.amtRight, y + 6, { size: 7.6, bold: true, color: C_WHITE, align: "right" });
    y += 20;
  };

  drawItemsHeader();

  items.forEach((it, idx) => {
    const descParts = [it.name || "Item"];
    if (it.variantLabel) descParts.push(`Option: ${it.variantLabel}`);
    if (it.customText) descParts.push(`Note: ${it.customText}`);
    const descLines = wrapPdfText(descParts.join(" - "), 295, 8.3, false, 3);
    const rowH = Math.max(22, 8 + descLines.length * 10.5);

    ensureSpace(rowH + 4, drawItemsHeader);

    if (idx % 2 === 1) doc.rect(MARGIN, y, CONTENT_W, rowH, { fill: C_SURFACE });
    doc.line(MARGIN, y + rowH, MARGIN + CONTENT_W, y + rowH, { color: C_LINE, lineWidth: 0.4 });

    doc.text(String(idx + 1), col.num, y + 5, { size: 8.2, color: C_MUTED });
    descLines.forEach((ln, li) => {
      doc.text(ln, col.item, y + 4.5 + li * 10, {
        size: li === 0 ? 8.4 : 7.6,
        bold: li === 0,
        color: li === 0 ? C_INK : C_MUTED,
        maxWidth: 295,
      });
    });
    const qty = Number(it.quantity || 1);
    const price = Number(it.price || 0);
    doc.text(String(qty), col.qtyRight, y + 5, { size: 8.3, color: C_INK_SOFT, align: "right" });
    doc.text(formatPKR(price), col.rateRight, y + 5, { size: 8.3, color: C_INK_SOFT, align: "right" });
    doc.text(formatPKR(price * qty), col.amtRight, y + 5, { size: 8.4, bold: true, color: C_INK, align: "right" });
    y += rowH;
  });

  y += 14;

  // 4. Order Totals Box
  const sumW = 248;
  const sumX = A4_WIDTH - MARGIN - sumW;
  const hasDiscount = Number(order?.discount || 0) > 0;
  const sumH = hasDiscount ? 104 : 88;
  ensureSpace(sumH + 18);

  // Left-side customer notes (if any)
  if (order?.notes) {
    const nLines = wrapPdfText(`Order Notes: ${order.notes}`, CONTENT_W - sumW - 22, 8, false, 5);
    doc.rect(MARGIN, y, CONTENT_W - sumW - 14, sumH, { fill: C_SURFACE, stroke: C_LINE, lineWidth: 0.6 });
    doc.text("CUSTOMER NOTE", MARGIN + 9, y + 8, { size: 7.2, bold: true, color: C_MUTED });
    nLines.forEach((ln, idx) => {
      doc.text(ln, MARGIN + 9, y + 21 + idx * 10.5, { size: 8, color: C_INK_SOFT, maxWidth: CONTENT_W - sumW - 30 });
    });
  }

  doc.rect(sumX, y, sumW, sumH, { fill: C_WHITE, stroke: C_BRASS, lineWidth: 0.9 });
  let sY = y + 10;
  doc.text("Subtotal", sumX + 10, sY, { size: 8.5, color: C_INK_SOFT });
  doc.text(formatPKR(order?.subtotal || 0), sumX + sumW - 10, sY, { size: 8.5, bold: true, color: C_INK, align: "right" });
  sY += 15;

  if (hasDiscount) {
    doc.text(`Discount${order?.couponCode ? ` (${sanitizePdfText(order.couponCode)})` : ""}`, sumX + 10, sY, {
      size: 8.5,
      color: C_OK,
    });
    doc.text(`-${formatPKR(order.discount)}`, sumX + sumW - 10, sY, {
      size: 8.5,
      bold: true,
      color: C_OK,
      align: "right",
    });
    sY += 15;
  }

  doc.text("Delivery", sumX + 10, sY, { size: 8.5, color: C_INK_SOFT });
  doc.text(Number(order?.shipping || 0) === 0 ? "Free" : formatPKR(order.shipping), sumX + sumW - 10, sY, {
    size: 8.5,
    bold: true,
    color: C_INK,
    align: "right",
  });

  const gtY = y + sumH - 32;
  doc.rect(sumX + 6, gtY, sumW - 12, 26, { fill: C_ZEBRA, stroke: C_BRASS, lineWidth: 0.7 });
  doc.text("GRAND TOTAL (PKR)", sumX + 12, gtY + 8, { size: 8.5, bold: true, color: C_INK });
  doc.text(formatPKR(order?.total || 0), sumX + sumW - 12, gtY + 6.5, {
    size: 11.5,
    bold: true,
    color: C_INK,
    align: "right",
  });

  addPageFooters(doc, {
    storeName,
    refLabel: `Invoice ${order?.orderNo || ""}`,
    generatedAt,
  });

  return doc.finalize({ createdAt: generatedAt });
}

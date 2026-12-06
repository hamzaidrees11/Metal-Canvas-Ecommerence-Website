// Builds the Metal Canvas Executive Sales & Orders PDF Report for any selected date range/filter.

import { A4_HEIGHT, A4_WIDTH, PdfDocument, wrapPdfText } from "./pdf-builder.js";
import { formatPktDate, formatPktDateTime } from "./sales-report.js";
import { DEFAULT_STORE, formatPKR, paymentLabel } from "./store.js";

// Metal Canvas brand palette (RGB 0..1)
const C_INK = [0.09, 0.086, 0.078]; // #171614 charcoal
const C_INK_SOFT = [0.27, 0.255, 0.235];
const C_MUTED = [0.46, 0.43, 0.39];
const C_BRASS = [0.71, 0.545, 0.278]; // #b58b47 antique brass
const C_BRASS_LIGHT = [0.91, 0.81, 0.62];
const C_WHITE = [1, 1, 1];
const C_SURFACE = [0.985, 0.978, 0.966];
const C_ZEBRA = [0.968, 0.958, 0.94];
const C_LINE = [0.87, 0.84, 0.79];
const C_OK = [0.13, 0.48, 0.26];
const C_WARN = [0.68, 0.42, 0.08];
const C_DANGER = [0.68, 0.16, 0.16];

const MARGIN = 36;
const CONTENT_W = A4_WIDTH - MARGIN * 2; // 523.28pt
const FOOTER_LIMIT_Y = A4_HEIGHT - 46;

function statusColor(status) {
  if (status === "DELIVERED" || status === "CONFIRMED") return C_OK;
  if (status === "CANCELLED") return C_DANGER;
  if (status === "PENDING") return C_WARN;
  return C_INK;
}

function shortPayment(method) {
  if (method === "CARD") return "Card";
  if (method === "COD") return "COD";
  if (method === "EASYPAISA") return "Easypaisa";
  if (method === "BANK") return "Bank";
  return paymentLabel(method);
}

/**
 * Generates a multi-page PDF Buffer containing full KPI summary, payment/status breakdowns,
 * top selling products, and the complete filtered orders ledger.
 */
export function generateSalesReportPdf({
  store = DEFAULT_STORE,
  period,
  filters = {},
  summary,
  orders = [],
  generatedAt = new Date(),
}) {
  const storeName = store?.storeName || DEFAULT_STORE.storeName;
  const periodLabel = period?.label || "Lifetime (All Time)";

  const doc = new PdfDocument({
    width: A4_WIDTH,
    height: A4_HEIGHT,
    title: `${storeName} - Sales Report (${periodLabel})`,
    author: storeName,
  });

  doc.newPage();

  // 1. Top dark charcoal header banner with antique brass accent stripe
  const headerH = 78;
  doc.rect(0, 0, A4_WIDTH, headerH, { fill: C_INK });
  doc.rect(0, headerH, A4_WIDTH, 3.5, { fill: C_BRASS });

  doc.text(storeName.toUpperCase(), MARGIN, 16, { size: 17, bold: true, color: C_WHITE });
  doc.text("Sales & Revenue Report", MARGIN, 38, { size: 10.5, bold: false, color: C_BRASS_LIGHT });
  doc.text(
    `${store?.city || DEFAULT_STORE.city}  |  www.metalcanvas.me`,
    MARGIN,
    55,
    { size: 8, color: [0.76, 0.73, 0.68] }
  );

  doc.text("REPORT PERIOD", A4_WIDTH - MARGIN, 16, {
    size: 7.5,
    bold: true,
    color: C_BRASS_LIGHT,
    align: "right",
  });
  doc.text(periodLabel, A4_WIDTH - MARGIN, 29, {
    size: 10,
    bold: true,
    color: C_WHITE,
    align: "right",
    maxWidth: 250,
  });
  doc.text(`Generated: ${formatPktDateTime(generatedAt)}`, A4_WIDTH - MARGIN, 45, {
    size: 8,
    color: [0.78, 0.75, 0.7],
    align: "right",
  });

  const activeFilterBits = [];
  if (filters.status) activeFilterBits.push(`Status: ${filters.status}`);
  if (filters.paymentStatus) activeFilterBits.push(`Payment: ${filters.paymentStatus.replace("_", " ")}`);
  if (filters.paymentMethod) activeFilterBits.push(`Method: ${shortPayment(filters.paymentMethod)}`);
  if (filters.q) activeFilterBits.push(`Search: "${filters.q}"`);
  if (activeFilterBits.length > 0) {
    doc.text(activeFilterBits.join(" | "), A4_WIDTH - MARGIN, 58, {
      size: 7.5,
      color: C_BRASS_LIGHT,
      align: "right",
      maxWidth: 270,
    });
  }

  let y = headerH + 18;

  const ensureSpace = (neededHeight, onNewPage = null) => {
    if (y + neededHeight <= FOOTER_LIMIT_Y) return;
    doc.newPage();
    // Compact running header on continuation pages
    doc.rect(0, 0, A4_WIDTH, 30, { fill: C_INK });
    doc.rect(0, 30, A4_WIDTH, 2, { fill: C_BRASS });
    doc.text(`${storeName.toUpperCase()} - SALES REPORT`, MARGIN, 10, {
      size: 9,
      bold: true,
      color: C_WHITE,
    });
    doc.text(periodLabel, A4_WIDTH - MARGIN, 10, {
      size: 8.5,
      color: C_BRASS_LIGHT,
      align: "right",
      maxWidth: 260,
    });
    y = 44;
    if (onNewPage) onNewPage();
  };

  // 2. Executive KPI Cards (4 cards in a row)
  doc.text("EXECUTIVE SUMMARY", MARGIN, y, { size: 8, bold: true, color: C_MUTED });
  y += 14;

  const kpiGap = 8;
  const kpiW = (CONTENT_W - kpiGap * 3) / 4;
  const kpiH = 56;
  const kpis = [
    {
      label: "NET SALES REVENUE",
      value: formatPKR(summary.grossSales),
      sub: `Paid: ${formatPKR(summary.paidRevenue)}`,
      accent: C_BRASS,
    },
    {
      label: "TOTAL ORDERS",
      value: String(summary.totalOrders),
      sub: `${summary.activeOrders} active | ${summary.cancelledOrders} cancelled`,
      accent: C_INK,
    },
    {
      label: "AVG ORDER VALUE",
      value: formatPKR(summary.avgOrderValue),
      sub: `Discounts: ${formatPKR(summary.discountSum)}`,
      accent: C_INK_SOFT,
    },
    {
      label: "UNITS SOLD",
      value: String(summary.unitsSold),
      sub: `Shipping: ${formatPKR(summary.shippingSum)}`,
      accent: C_OK,
    },
  ];

  kpis.forEach((card, idx) => {
    const cx = MARGIN + idx * (kpiW + kpiGap);
    doc.rect(cx, y, kpiW, kpiH, { fill: C_SURFACE, stroke: C_LINE, lineWidth: 0.7 });
    doc.rect(cx, y, kpiW, 3, { fill: card.accent });
    doc.text(card.label, cx + 8, y + 9, { size: 6.8, bold: true, color: C_MUTED, maxWidth: kpiW - 14 });
    doc.text(card.value, cx + 8, y + 22, { size: 13, bold: true, color: C_INK, maxWidth: kpiW - 14 });
    doc.text(card.sub, cx + 8, y + 41, { size: 7.2, color: C_MUTED, maxWidth: kpiW - 14 });
  });

  y += kpiH + 18;

  // 3. Side-by-side Breakdown: Payment Methods (left) & Order Statuses (right)
  const colGap = 14;
  const halfW = (CONTENT_W - colGap) / 2;
  const leftX = MARGIN;
  const rightX = MARGIN + halfW + colGap;

  doc.text("SALES BY PAYMENT METHOD (ACTIVE ORDERS)", leftX, y, { size: 7.8, bold: true, color: C_MUTED });
  doc.text("ORDERS BY STATUS", rightX, y, { size: 7.8, bold: true, color: C_MUTED });
  y += 13;

  const rowH = 18;
  const pmRows = summary.byPayment || [];
  const stRows = summary.byStatus || [];
  const boxRows = Math.max(pmRows.length, stRows.length);
  const boxH = 19 + boxRows * rowH;

  // Left table frame + header
  doc.rect(leftX, y, halfW, boxH, { fill: C_WHITE, stroke: C_LINE, lineWidth: 0.6 });
  doc.rect(leftX, y, halfW, 19, { fill: C_ZEBRA });
  doc.text("Method", leftX + 7, y + 5.5, { size: 7.5, bold: true, color: C_INK });
  doc.text("Orders", leftX + 126, y + 5.5, { size: 7.5, bold: true, color: C_INK, align: "right" });
  doc.text("Revenue", leftX + 206, y + 5.5, { size: 7.5, bold: true, color: C_INK, align: "right" });
  doc.text("Share", leftX + halfW - 7, y + 5.5, { size: 7.5, bold: true, color: C_INK, align: "right" });

  pmRows.forEach((pm, idx) => {
    const ry = y + 19 + idx * rowH;
    if (idx > 0) doc.line(leftX, ry, leftX + halfW, ry, { color: C_LINE, lineWidth: 0.4 });
    doc.text(pm.label, leftX + 7, ry + 5, { size: 8, color: C_INK, maxWidth: 92 });
    doc.text(String(pm.count), leftX + 126, ry + 5, { size: 8, color: C_INK_SOFT, align: "right" });
    doc.text(formatPKR(pm.total), leftX + 206, ry + 5, { size: 8, bold: true, color: C_INK, align: "right" });
    doc.text(`${pm.sharePct}%`, leftX + halfW - 7, ry + 5, { size: 7.8, color: C_MUTED, align: "right" });
  });

  // Right table frame + header
  doc.rect(rightX, y, halfW, boxH, { fill: C_WHITE, stroke: C_LINE, lineWidth: 0.6 });
  doc.rect(rightX, y, halfW, 19, { fill: C_ZEBRA });
  doc.text("Status", rightX + 7, y + 5.5, { size: 7.5, bold: true, color: C_INK });
  doc.text("Orders", rightX + 140, y + 5.5, { size: 7.5, bold: true, color: C_INK, align: "right" });
  doc.text("Amount", rightX + halfW - 7, y + 5.5, { size: 7.5, bold: true, color: C_INK, align: "right" });

  stRows.forEach((st, idx) => {
    const ry = y + 19 + idx * rowH;
    if (idx > 0) doc.line(rightX, ry, rightX + halfW, ry, { color: C_LINE, lineWidth: 0.4 });
    doc.text(st.status, rightX + 7, ry + 5, { size: 8, bold: true, color: statusColor(st.status) });
    doc.text(String(st.count), rightX + 140, ry + 5, { size: 8, color: C_INK_SOFT, align: "right" });
    doc.text(formatPKR(st.total), rightX + halfW - 7, ry + 5, { size: 8, bold: true, color: C_INK, align: "right" });
  });

  y += boxH + 18;

  // 4. Top Selling Products in Period
  const topProducts = summary.topProducts || [];
  if (topProducts.length > 0) {
    const drawTopHeader = () => {
      doc.rect(MARGIN, y, CONTENT_W, 19, { fill: C_INK });
      doc.text("#", MARGIN + 7, y + 5.5, { size: 7.5, bold: true, color: C_WHITE });
      doc.text("Product", MARGIN + 26, y + 5.5, { size: 7.5, bold: true, color: C_WHITE });
      doc.text("Orders", MARGIN + 355, y + 5.5, { size: 7.5, bold: true, color: C_WHITE, align: "right" });
      doc.text("Units Sold", MARGIN + 422, y + 5.5, { size: 7.5, bold: true, color: C_WHITE, align: "right" });
      doc.text("Revenue (PKR)", MARGIN + CONTENT_W - 7, y + 5.5, {
        size: 7.5,
        bold: true,
        color: C_WHITE,
        align: "right",
      });
      y += 19;
    };

    ensureSpace(56);
    doc.text(`TOP SELLING PRODUCTS (${topProducts.length})`, MARGIN, y, {
      size: 8,
      bold: true,
      color: C_MUTED,
    });
    y += 13;
    drawTopHeader();

    topProducts.forEach((prod, idx) => {
      ensureSpace(19, drawTopHeader);
      if (idx % 2 === 1) doc.rect(MARGIN, y, CONTENT_W, 18, { fill: C_SURFACE });
      doc.line(MARGIN, y + 18, MARGIN + CONTENT_W, y + 18, { color: C_LINE, lineWidth: 0.4 });
      doc.text(String(idx + 1), MARGIN + 7, y + 5, { size: 8, color: C_MUTED });
      doc.text(prod.name, MARGIN + 26, y + 5, { size: 8, bold: true, color: C_INK, maxWidth: 295 });
      doc.text(String(prod.orders), MARGIN + 355, y + 5, { size: 8, color: C_INK_SOFT, align: "right" });
      doc.text(String(prod.units), MARGIN + 422, y + 5, { size: 8, color: C_INK_SOFT, align: "right" });
      doc.text(formatPKR(prod.revenue), MARGIN + CONTENT_W - 7, y + 5, {
        size: 8,
        bold: true,
        color: C_INK,
        align: "right",
      });
      y += 18;
    });
    y += 16;
  }

  // 5. Complete Filtered Orders Ledger
  const col = {
    orderNo: MARGIN + 5,
    date: MARGIN + 72,
    customer: MARGIN + 128,
    items: MARGIN + 252,
    payment: MARGIN + 356,
    status: MARGIN + 414,
    totalRight: MARGIN + CONTENT_W - 5,
  };

  const drawOrdersHeader = () => {
    doc.rect(MARGIN, y, CONTENT_W, 20, { fill: C_INK });
    doc.text("Order #", col.orderNo, y + 6, { size: 7.4, bold: true, color: C_WHITE });
    doc.text("Date", col.date, y + 6, { size: 7.4, bold: true, color: C_WHITE });
    doc.text("Customer & City", col.customer, y + 6, { size: 7.4, bold: true, color: C_WHITE });
    doc.text("Items", col.items, y + 6, { size: 7.4, bold: true, color: C_WHITE });
    doc.text("Payment", col.payment, y + 6, { size: 7.4, bold: true, color: C_WHITE });
    doc.text("Status", col.status, y + 6, { size: 7.4, bold: true, color: C_WHITE });
    doc.text("Total", col.totalRight, y + 6, { size: 7.4, bold: true, color: C_WHITE, align: "right" });
    y += 20;
  };

  ensureSpace(64);
  doc.text(`COMPLETE FILTERED ORDERS LEDGER (${orders.length})`, MARGIN, y, {
    size: 8,
    bold: true,
    color: C_MUTED,
  });
  y += 13;
  drawOrdersHeader();

  if (orders.length === 0) {
    doc.rect(MARGIN, y, CONTENT_W, 34, { fill: C_SURFACE, stroke: C_LINE, lineWidth: 0.6 });
    doc.text(
      "No orders matched the selected date range and filter criteria.",
      MARGIN + CONTENT_W / 2,
      y + 13,
      { size: 9, color: C_MUTED, align: "center" }
    );
    y += 42;
  } else {
    orders.forEach((o, idx) => {
      const itemSummary =
        Array.isArray(o.items) && o.items.length > 0
          ? o.items.map((i) => `${i.name} x${i.quantity}`).join(", ")
          : "-";
      const itemLines = wrapPdfText(itemSummary, 98, 7.2, false, 2);
      const rowHeight = Math.max(25, 10 + itemLines.length * 9.5);

      ensureSpace(rowHeight + 4, drawOrdersHeader);

      if (idx % 2 === 1) {
        doc.rect(MARGIN, y, CONTENT_W, rowHeight, { fill: C_SURFACE });
      }
      doc.line(MARGIN, y + rowHeight, MARGIN + CONTENT_W, y + rowHeight, { color: C_LINE, lineWidth: 0.4 });

      doc.text(o.orderNo || `#${o.id}`, col.orderNo, y + 5, {
        size: 7.6,
        bold: true,
        color: C_INK,
        maxWidth: 64,
      });
      doc.text(formatPktDate(o.createdAt), col.date, y + 5, {
        size: 7.4,
        color: C_INK_SOFT,
        maxWidth: 52,
      });

      doc.text(o.name || "-", col.customer, y + 4.5, {
        size: 7.6,
        bold: true,
        color: C_INK,
        maxWidth: 118,
      });
      doc.text(`${o.city || ""}${o.phone ? ` - ${o.phone}` : ""}`, col.customer, y + 14.5, {
        size: 6.8,
        color: C_MUTED,
        maxWidth: 118,
      });

      itemLines.forEach((ln, li) => {
        doc.text(ln, col.items, y + 4.5 + li * 9.2, { size: 7.2, color: C_INK_SOFT, maxWidth: 98 });
      });

      doc.text(shortPayment(o.paymentMethod), col.payment, y + 4.5, {
        size: 7.4,
        color: C_INK,
        maxWidth: 54,
      });
      doc.text((o.paymentStatus || "").replace("_", " "), col.payment, y + 14.5, {
        size: 6.5,
        color: o.paymentStatus === "PAID" ? C_OK : C_MUTED,
        maxWidth: 54,
      });

      doc.text(o.status || "", col.status, y + 5, {
        size: 7.2,
        bold: true,
        color: statusColor(o.status),
        maxWidth: 50,
      });

      doc.text(formatPKR(o.total), col.totalRight, y + 4.5, {
        size: 7.8,
        bold: true,
        color: o.status === "CANCELLED" ? C_MUTED : C_INK,
        align: "right",
      });
      if (Number(o.discount || 0) > 0) {
        doc.text(`-${formatPKR(o.discount)}`, col.totalRight, y + 14.5, {
          size: 6.6,
          color: C_WARN,
          align: "right",
        });
      }

      y += rowHeight;
    });

    // Grand Total Bar at bottom of Orders Ledger
    ensureSpace(34);
    y += 4;
    doc.rect(MARGIN, y, CONTENT_W, 26, { fill: C_ZEBRA, stroke: C_BRASS, lineWidth: 0.8 });
    doc.text(
      `NET SALES (EXCL. CANCELLED): ${formatPKR(summary.grossSales)}   |   PAID: ${formatPKR(
        summary.paidRevenue
      )}   |   DISCOUNTS: ${formatPKR(summary.discountSum)}`,
      MARGIN + 8,
      y + 8.5,
      { size: 7.8, bold: true, color: C_INK, maxWidth: CONTENT_W - 110 }
    );
    doc.text(`${summary.activeOrders} Active / ${summary.totalOrders} Total`, MARGIN + CONTENT_W - 8, y + 8.5, {
      size: 7.8,
      bold: true,
      color: C_BRASS,
      align: "right",
    });
  }

  // 6. Stamp consistent page footer on every page (Page X of Y)
  const totalPages = doc.pages.length;
  for (let i = 0; i < totalPages; i += 1) {
    doc.setPage(i);
    const fy = A4_HEIGHT - 30;
    doc.line(MARGIN, fy - 6, A4_WIDTH - MARGIN, fy - 6, { color: C_LINE, lineWidth: 0.5 });
    doc.text(`${storeName}  |  ${periodLabel}`, MARGIN, fy, {
      size: 7.5,
      color: C_MUTED,
      maxWidth: 380,
    });
    doc.text(`Page ${i + 1} of ${totalPages}`, A4_WIDTH - MARGIN, fy, {
      size: 7.5,
      bold: true,
      color: C_INK_SOFT,
      align: "right",
    });
  }

  return doc.finalize({ createdAt: generatedAt });
}

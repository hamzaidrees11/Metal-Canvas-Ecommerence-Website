// Shared date-range filtering & sales summary analytics for Metal Canvas Admin reports.
// All date boundaries align to Pakistan Standard Time (PKT, UTC+05:00) so daily/weekly/monthly/yearly
// totals match local store business days regardless of server UTC timezone.

import { ORDER_STATUSES, paymentLabel } from "./store.js";

export const SALES_RANGE_PRESETS = ["lifetime", "week", "month", "year", "custom"];
export const ALLOWED_PAYMENT_STATUSES = ["UNPAID", "PENDING_VERIFICATION", "PAID"];
export const ALLOWED_PAYMENT_METHODS = ["CARD", "COD", "EASYPAISA", "BANK"];

const PKT_OFFSET_MS = 5 * 60 * 60 * 1000;
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL_MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function pad2(n) {
  return String(n).padStart(2, "0");
}

/** Extracts { year, month (1-12), day (1-31), iso } in Pakistan Standard Time (UTC+5). */
export function getPktDateParts(date = new Date()) {
  const shifted = new Date(date.getTime() + PKT_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  return {
    year,
    month,
    day,
    iso: `${year}-${pad2(month)}-${pad2(day)}`,
  };
}

/** Strictly parses a YYYY-MM-DD calendar date string; returns null if invalid. */
export function parseIsoDateParts(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day, iso: `${year}-${pad2(month)}-${pad2(day)}` };
}

/** Start of the given PKT calendar day as a UTC Date (YYYY-MM-DDT00:00:00.000+05:00). */
export function pktStartOfDay({ year, month, day }) {
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0) - PKT_OFFSET_MS);
}

/** End of the given PKT calendar day as a UTC Date (YYYY-MM-DDT23:59:59.999+05:00). */
export function pktEndOfDay({ year, month, day }) {
  return new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999) - PKT_OFFSET_MS);
}

/** Formats parsed date parts as "6 Dec 2026". */
export function formatDateParts(parts) {
  if (!parts) return "";
  return `${parts.day} ${MONTH_NAMES[parts.month - 1]} ${parts.year}`;
}

/** Formats any Date into a compact PKT date string like "6 Dec 2026". */
export function formatPktDate(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  return formatDateParts(getPktDateParts(d));
}

/** Formats any Date into a compact PKT date+time string like "6 Dec 2026, 08:35 PKT". */
export function formatPktDateTime(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  const shifted = new Date(d.getTime() + PKT_OFFSET_MS);
  const parts = getPktDateParts(d);
  const hh = pad2(shifted.getUTCHours());
  const mm = pad2(shifted.getUTCMinutes());
  return `${formatDateParts(parts)}, ${hh}:${mm} PKT`;
}

/**
 * Resolves preset (`lifetime`, `week`, `month`, `year`, `custom`) + optional `from`/`to` YYYY-MM-DD strings
 * into concrete UTC Date bounds (aligned to PKT), human-readable label, and download filename slug.
 */
export function resolveSalesDateRange({ range = "", from = "", to = "" } = {}, now = new Date()) {
  const today = getPktDateParts(now);
  const rawRange = typeof range === "string" ? range.trim().toLowerCase() : "";
  const parsedFrom = parseIsoDateParts(from);
  const parsedTo = parseIsoDateParts(to);

  let mode = SALES_RANGE_PRESETS.includes(rawRange) ? rawRange : "";
  if (!mode) {
    mode = parsedFrom || parsedTo ? "custom" : "lifetime";
  }

  if (mode === "week") {
    const startUtc = new Date(Date.UTC(today.year, today.month - 1, today.day) - 6 * 24 * 60 * 60 * 1000);
    const startParts = {
      year: startUtc.getUTCFullYear(),
      month: startUtc.getUTCMonth() + 1,
      day: startUtc.getUTCDate(),
      iso: `${startUtc.getUTCFullYear()}-${pad2(startUtc.getUTCMonth() + 1)}-${pad2(startUtc.getUTCDate())}`,
    };
    return {
      range: "week",
      from: startParts.iso,
      to: today.iso,
      start: pktStartOfDay(startParts),
      end: pktEndOfDay(today),
      label: `Last 7 Days (${formatDateParts(startParts)} - ${formatDateParts(today)})`,
      shortLabel: "Last 7 Days",
      filenameSlug: `week-${startParts.iso}-to-${today.iso}`,
      isFiltered: true,
    };
  }

  if (mode === "month") {
    const startParts = {
      year: today.year,
      month: today.month,
      day: 1,
      iso: `${today.year}-${pad2(today.month)}-01`,
    };
    return {
      range: "month",
      from: startParts.iso,
      to: today.iso,
      start: pktStartOfDay(startParts),
      end: pktEndOfDay(today),
      label: `This Month (${FULL_MONTH_NAMES[today.month - 1]} ${today.year})`,
      shortLabel: "This Month",
      filenameSlug: `month-${today.year}-${pad2(today.month)}`,
      isFiltered: true,
    };
  }

  if (mode === "year") {
    const startParts = {
      year: today.year,
      month: 1,
      day: 1,
      iso: `${today.year}-01-01`,
    };
    return {
      range: "year",
      from: startParts.iso,
      to: today.iso,
      start: pktStartOfDay(startParts),
      end: pktEndOfDay(today),
      label: `This Year (${today.year})`,
      shortLabel: `Year ${today.year}`,
      filenameSlug: `year-${today.year}`,
      isFiltered: true,
    };
  }

  if (mode === "custom") {
    let fromParts = parsedFrom;
    let toParts = parsedTo;
    if (fromParts && toParts && fromParts.iso > toParts.iso) {
      [fromParts, toParts] = [toParts, fromParts];
    }
    if (fromParts || toParts) {
      const start = fromParts ? pktStartOfDay(fromParts) : null;
      const end = toParts ? pktEndOfDay(toParts) : null;
      const label =
        fromParts && toParts
          ? `Custom (${formatDateParts(fromParts)} - ${formatDateParts(toParts)})`
          : fromParts
          ? `From ${formatDateParts(fromParts)} to Today`
          : `Up to ${formatDateParts(toParts)}`;
      const filenameSlug = `custom-${fromParts?.iso || "start"}-to-${toParts?.iso || today.iso}`;
      return {
        range: "custom",
        from: fromParts?.iso || "",
        to: toParts?.iso || "",
        start,
        end,
        label,
        shortLabel: "Custom Range",
        filenameSlug,
        isFiltered: true,
      };
    }
  }

  return {
    range: "lifetime",
    from: "",
    to: "",
    start: null,
    end: null,
    label: "Lifetime (All Time)",
    shortLabel: "Lifetime",
    filenameSlug: "lifetime",
    isFiltered: false,
  };
}

/**
 * Builds a Prisma Order `where` clause + normalized filter metadata from URL search params.
 */
export function buildOrderFilterWhere(params = {}, now = new Date()) {
  const period = resolveSalesDateRange(
    { range: params.range, from: params.from, to: params.to },
    now
  );

  const q = typeof params.q === "string" ? params.q.trim() : "";
  const rawStatus = typeof params.status === "string" ? params.status.trim().toUpperCase() : "";
  const status = ORDER_STATUSES.includes(rawStatus) ? rawStatus : "";

  const rawPaymentStatus =
    typeof params.paymentStatus === "string" ? params.paymentStatus.trim().toUpperCase() : "";
  const paymentStatus = ALLOWED_PAYMENT_STATUSES.includes(rawPaymentStatus) ? rawPaymentStatus : "";

  const rawPaymentMethod =
    typeof params.paymentMethod === "string" ? params.paymentMethod.trim().toUpperCase() : "";
  const paymentMethod = ALLOWED_PAYMENT_METHODS.includes(rawPaymentMethod) ? rawPaymentMethod : "";

  const where = {};
  if (period.start || period.end) {
    where.createdAt = {
      ...(period.start ? { gte: period.start } : {}),
      ...(period.end ? { lte: period.end } : {}),
    };
  }
  if (status) where.status = status;
  if (paymentStatus) where.paymentStatus = paymentStatus;
  if (paymentMethod) where.paymentMethod = paymentMethod;
  if (q) {
    where.OR = [
      { orderNo: { contains: q, mode: "insensitive" } },
      { name: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { phone: { contains: q, mode: "insensitive" } },
      { city: { contains: q, mode: "insensitive" } },
      { trackingNo: { contains: q, mode: "insensitive" } },
    ];
  }

  return {
    where,
    period,
    filters: { q, status, paymentStatus, paymentMethod },
  };
}

/** Serializes active report/order filters to a clean query string (without leading `?`). */
export function buildReportQueryString({
  range = "",
  from = "",
  to = "",
  q = "",
  status = "",
  paymentStatus = "",
  paymentMethod = "",
} = {}) {
  const p = new URLSearchParams();
  if (range && range !== "lifetime") p.set("range", range);
  if (range === "custom") {
    if (from) p.set("from", from);
    if (to) p.set("to", to);
  }
  if (q && q.trim()) p.set("q", q.trim());
  if (status) p.set("status", status);
  if (paymentStatus) p.set("paymentStatus", paymentStatus);
  if (paymentMethod) p.set("paymentMethod", paymentMethod);
  return p.toString();
}

/**
 * Aggregates complete sales KPIs, payment method shares, order status distribution,
 * top selling products, and daily revenue buckets from a filtered list of orders.
 */
export function summarizeSalesOrders(orders = []) {
  const list = Array.isArray(orders) ? orders : [];
  const active = list.filter((o) => o.status !== "CANCELLED");
  const cancelled = list.filter((o) => o.status === "CANCELLED");

  let grossSales = 0;
  let paidRevenue = 0;
  let subtotalSum = 0;
  let discountSum = 0;
  let shippingSum = 0;
  let unitsSold = 0;

  const customerKeys = new Set();
  const statusMap = new Map(ORDER_STATUSES.map((s) => [s, { status: s, count: 0, total: 0 }]));
  const paymentMap = new Map(
    ALLOWED_PAYMENT_METHODS.map((m) => [m, { method: m, label: paymentLabel(m), count: 0, total: 0 }])
  );
  const productMap = new Map();
  const dailyMap = new Map();

  for (const o of list) {
    const total = Number(o.total || 0);
    const statusBucket = statusMap.get(o.status) || { status: o.status || "UNKNOWN", count: 0, total: 0 };
    statusBucket.count += 1;
    statusBucket.total += total;
    statusMap.set(statusBucket.status, statusBucket);

    if (o.status === "CANCELLED") continue;

    grossSales += total;
    subtotalSum += Number(o.subtotal || 0);
    discountSum += Number(o.discount || 0);
    shippingSum += Number(o.shipping || 0);
    if (o.paymentStatus === "PAID") paidRevenue += total;

    const custKey = (o.email || o.phone || o.name || String(o.id || "")).trim().toLowerCase();
    if (custKey) customerKeys.add(custKey);

    const pmKey = ALLOWED_PAYMENT_METHODS.includes(o.paymentMethod) ? o.paymentMethod : o.paymentMethod || "OTHER";
    const pmBucket = paymentMap.get(pmKey) || {
      method: pmKey,
      label: paymentLabel(pmKey),
      count: 0,
      total: 0,
    };
    pmBucket.count += 1;
    pmBucket.total += total;
    paymentMap.set(pmKey, pmBucket);

    if (o.createdAt) {
      const dateIso = getPktDateParts(new Date(o.createdAt)).iso;
      const dayBucket = dailyMap.get(dateIso) || { date: dateIso, orders: 0, revenue: 0 };
      dayBucket.orders += 1;
      dayBucket.revenue += total;
      dailyMap.set(dateIso, dayBucket);
    }

    const items = Array.isArray(o.items) ? o.items : [];
    const seenProductsInOrder = new Set();
    for (const it of items) {
      const qty = Math.max(0, Number(it.quantity || 0));
      const lineRev = Math.max(0, Number(it.price || 0)) * qty;
      unitsSold += qty;

      const prodName = String(it.name || "Product").trim();
      const prodKey = `${it.productId || prodName}`;
      const pb = productMap.get(prodKey) || { name: prodName, units: 0, revenue: 0, orders: 0 };
      pb.units += qty;
      pb.revenue += lineRev;
      if (!seenProductsInOrder.has(prodKey)) {
        pb.orders += 1;
        seenProductsInOrder.add(prodKey);
      }
      productMap.set(prodKey, pb);
    }
  }

  const cancelledValue = cancelled.reduce((s, o) => s + Number(o.total || 0), 0);
  const activeOrders = active.length;
  const avgOrderValue = activeOrders > 0 ? Math.round(grossSales / activeOrders) : 0;

  const byPayment = [...paymentMap.values()].map((entry) => ({
    ...entry,
    sharePct: grossSales > 0 ? Math.round((entry.total / grossSales) * 100) : 0,
  }));

  const byStatus = [...statusMap.values()];

  const topProducts = [...productMap.values()]
    .sort((a, b) => b.revenue - a.revenue || b.units - a.units || a.name.localeCompare(b.name))
    .slice(0, 10);

  const dailySeries = [...dailyMap.values()].sort((a, b) => a.date.localeCompare(b.date));

  return {
    totalOrders: list.length,
    activeOrders,
    cancelledOrders: cancelled.length,
    cancelledValue,
    grossSales,
    paidRevenue,
    unpaidRevenue: Math.max(0, grossSales - paidRevenue),
    subtotalSum,
    discountSum,
    shippingSum,
    avgOrderValue,
    unitsSold,
    uniqueCustomers: customerKeys.size,
    byPayment,
    byStatus,
    topProducts,
    dailySeries,
  };
}

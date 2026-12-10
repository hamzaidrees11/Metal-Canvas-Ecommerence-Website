import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { ORDER_STATUSES, formatPKR, optimizeImageUrl, paymentLabel } from "@/lib/store";
import { parseBankPaymentRef } from "@/lib/payment-validation";
import { getStoreSettings } from "@/lib/settings";
import { buildOrderFilterWhere, summarizeSalesOrders } from "@/lib/sales-report";
import OrderStatusControls from "@/components/OrderStatusControls";
import AdminSalesFilter from "@/components/AdminSalesFilter";
import AdminSalesResetButton from "@/components/AdminSalesResetButton";
import { PrinterIcon } from "@/components/Icons";

export const dynamic = "force-dynamic";

export default async function AdminOrdersPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const rawRange = typeof sp.range === "string" ? sp.range : "";
  const rawFrom = typeof sp.from === "string" ? sp.from : "";
  const rawTo = typeof sp.to === "string" ? sp.to : "";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const status = typeof sp.status === "string" ? sp.status : "";
  const paymentStatus = typeof sp.paymentStatus === "string" ? sp.paymentStatus : "";
  const paymentMethod = typeof sp.paymentMethod === "string" ? sp.paymentMethod : "";

  const { where, period, filters } = buildOrderFilterWhere({
    range: rawRange,
    from: rawFrom,
    to: rawTo,
    q,
    status,
    paymentStatus,
    paymentMethod,
  });

  const [orders, allTimeOrderCount, archivedProductCount, settings] = await Promise.all([
    prisma.order.findMany({
      where,
      include: { items: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.order.count(),
    prisma.product.count({ where: { active: false } }),
    getStoreSettings(),
  ]);
  const hasCardOrders = orders.some((o) => o.paymentMethod === "CARD") || filters.paymentMethod === "CARD";

  const summary = summarizeSalesOrders(orders);
  const hasAnyFilter = Boolean(
    period.isFiltered || filters.q || filters.status || filters.paymentStatus || filters.paymentMethod
  );

  return (
    <>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Fulfilment &amp; Sales Ledger</span>
          <h1 style={{ marginTop: "0.25rem" }}>Orders ({orders.length})</h1>
        </div>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
          <AdminSalesResetButton
            totalOrders={allTimeOrderCount}
            archivedProductCount={archivedProductCount}
          />
        </div>
      </div>

      {/* Date Range Presets (Lifetime / Week / Month / Year / Custom Date) + PDF & CSV Download */}
      <AdminSalesFilter
        key={`${period.range}-${period.from}-${period.to}-${filters.status}-${filters.paymentStatus}-${filters.paymentMethod}-${filters.q}`}
        basePath="/admin/orders"
        range={period.range}
        from={period.from}
        to={period.to}
        periodLabel={period.label}
        extraFilters={{
          q: filters.q,
          status: filters.status,
          paymentStatus: filters.paymentStatus,
          paymentMethod: filters.paymentMethod,
        }}
      />

      {/* Compact Filtered Sales Totals Strip */}
      <div className="orders-summary-strip" aria-label="Filtered sales totals">
        <div>
          <span className="muted">Net sales</span>
          <strong>{formatPKR(summary.grossSales)}</strong>
        </div>
        <div>
          <span className="muted">Paid</span>
          <strong>{formatPKR(summary.paidRevenue)}</strong>
        </div>
        <div>
          <span className="muted">Active / Cancelled</span>
          <strong>{summary.activeOrders} / {summary.cancelledOrders}</strong>
        </div>
        <div>
          <span className="muted">Discounts</span>
          <strong>{formatPKR(summary.discountSum)}</strong>
        </div>
      </div>

      <form className="admin-filters" method="get" action="/admin/orders">
        {period.range !== "lifetime" && <input type="hidden" name="range" value={period.range} />}
        {period.range === "custom" && period.from && <input type="hidden" name="from" value={period.from} />}
        {period.range === "custom" && period.to && <input type="hidden" name="to" value={period.to} />}
        <input
          name="q"
          className="input"
          placeholder="Search order #, name, phone, city…"
          defaultValue={filters.q}
        />
        <select name="status" className="select inline-select" defaultValue={filters.status}>
          <option value="">All statuses</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select name="paymentStatus" className="select inline-select" defaultValue={filters.paymentStatus}>
          <option value="">All payments</option>
          <option value="UNPAID">UNPAID</option>
          <option value="PENDING_VERIFICATION">PENDING VERIFICATION</option>
          <option value="PAID">PAID</option>
        </select>
        <select name="paymentMethod" className="select inline-select" defaultValue={filters.paymentMethod}>
          <option value="">All methods</option>
          {(settings.cardPaymentEnabled || hasCardOrders) && <option value="CARD">Credit / Debit Card</option>}
          <option value="COD">Cash on Delivery</option>
          <option value="BANK">Bank Transfer</option>
        </select>
        <button type="submit" className="btn btn-sm">
          Filter
        </button>
        {hasAnyFilter && (
          <Link href="/admin/orders" className="btn btn-ghost btn-sm">
            Reset all
          </Link>
        )}
      </form>

      {orders.length === 0 ? (
        <div className="empty">
          <h3>No matching orders</h3>
          <p className="muted">Try clearing filters, changing the date range, or waiting for new customer orders.</p>
        </div>
      ) : (
        orders.map((o) => (
          <article className="order-card" key={o.id}>
            <div className="order-card-head">
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
                  <Link href={`/order/${o.orderNo}`} className="link">
                    <strong>{o.orderNo}</strong>
                  </Link>
                  <Link href={`/admin/orders/${o.id}/invoice`} className="btn btn-ghost btn-sm" style={{ padding: "0.25rem 0.6rem", fontSize: "0.78rem" }}>
                    <PrinterIcon size={14} /> Invoice
                  </Link>
                </div>
                <div className="muted" style={{ fontSize: "0.82rem", marginTop: "0.2rem" }}>
                  {new Date(o.createdAt).toLocaleString("en-PK", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "flex-start", gap: "0.85rem", flexWrap: "wrap" }}>
                <OrderStatusControls
                  id={o.id}
                  status={o.status}
                  paymentStatus={o.paymentStatus}
                  courier={o.courier || ""}
                  trackingNo={o.trackingNo || ""}
                />
                <strong className="price" style={{ paddingTop: "0.35rem" }}>{formatPKR(o.total)}</strong>
              </div>
            </div>
            <div className="order-card-body">
              <div className="order-meta">
                <div>
                  <dt>Customer</dt>
                  <dd>
                    <strong>{o.name}</strong> · {o.phone}
                    <div className="muted">{o.email}</div>
                  </dd>
                </div>
                <div>
                  <dt>Delivery address</dt>
                  <dd>
                    {o.address}, {o.city}, {o.province}
                  </dd>
                </div>
                <div>
                  <dt>Payment &amp; Promo</dt>
                  <dd>
                    {paymentLabel(o.paymentMethod)}
                    {o.cardLast4 ? ` (${o.cardBrand || "Card"} •••• ${o.cardLast4})` : ""}{" "}
                    <span className={`badge badge-${o.paymentStatus}`}>{o.paymentStatus.replace("_", " ")}</span>
                    {(() => {
                      const bankPay = parseBankPaymentRef(o.paymentRef);
                      if (!bankPay.summary && !bankPay.receiptUrl) return null;
                      return (
                        <div style={{ display: "grid", gap: "0.3rem", marginTop: "0.25rem" }}>
                          {bankPay.summary && <div className="muted">Bank / Ref: {bankPay.summary}</div>}
                          {bankPay.receiptUrl && (
                            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                              <a href={bankPay.receiptUrl} target="_blank" rel="noreferrer">
                                <img
                                  src={optimizeImageUrl(bankPay.receiptUrl, 160)}
                                  alt="Uploaded bank payment receipt"
                                  loading="lazy"
                                  decoding="async"
                                  style={{
                                    width: 48,
                                    height: 48,
                                    objectFit: "cover",
                                    borderRadius: 6,
                                    border: "1px solid var(--line-strong)",
                                  }}
                                />
                              </a>
                              <a
                                href={bankPay.receiptUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="link"
                                style={{ fontSize: "0.82rem", fontWeight: 700 }}
                              >
                                View Payment Receipt ↗
                              </a>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                    {o.couponCode && (
                      <div className="muted">
                        Coupon: <strong>{o.couponCode}</strong> (−{formatPKR(o.discount)})
                      </div>
                    )}
                  </dd>
                </div>
              </div>
              {o.notes && (
                <div className="demo-box" style={{ padding: "0.6rem 0.85rem" }}>
                  <strong>Customer note:</strong> {o.notes}
                </div>
              )}
              <div style={{ display: "grid", gap: "0.5rem", paddingTop: "0.5rem", borderTop: "1px solid var(--line)" }}>
                {o.items.map((it) => (
                  <div className="mini-line" key={it.id}>
                    <div className="thumb">
                      <img src={optimizeImageUrl(it.image, 120)} alt="" loading="lazy" decoding="async" />
                      <b>{it.quantity}</b>
                    </div>
                    <span>
                      {it.name}
                      {it.variantLabel && <div className="muted" style={{ fontSize: "0.78rem" }}>{it.variantLabel}</div>}
                      {it.customText && <div className="muted" style={{ fontSize: "0.78rem" }}>Custom: “{it.customText}”</div>}
                      {it.customImage && (
                        <div>
                          <a href={it.customImage} target="_blank" rel="noreferrer" className="link" style={{ fontSize: "0.78rem" }}>
                            View custom upload ↗
                          </a>
                        </div>
                      )}
                    </span>
                    <span className="price" style={{ fontSize: "0.88rem" }}>
                      {formatPKR(it.price * it.quantity)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </article>
        ))
      )}
    </>
  );
}

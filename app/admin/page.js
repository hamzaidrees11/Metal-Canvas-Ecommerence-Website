import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatPKR, paymentLabel } from "@/lib/store";
import { parseBankPaymentRef } from "@/lib/payment-validation";
import { getSmtpStatus } from "@/lib/email";
import { getStoreSettings } from "@/lib/settings";
import {
  buildOrderFilterWhere,
  buildReportQueryString,
  formatPktDate,
  summarizeSalesOrders,
} from "@/lib/sales-report";
import AdminSalesFilter from "@/components/AdminSalesFilter";
import AdminSalesResetButton from "@/components/AdminSalesResetButton";
import { DownloadIcon } from "@/components/Icons";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const rawRange = typeof sp.range === "string" ? sp.range : "";
  const rawFrom = typeof sp.from === "string" ? sp.from : "";
  const rawTo = typeof sp.to === "string" ? sp.to : "";

  const { where: orderWhere, period } = buildOrderFilterWhere({
    range: rawRange,
    from: rawFrom,
    to: rawTo,
  });

  const customerWhere = { role: "USER" };
  if (period.start || period.end) {
    customerWhere.createdAt = {
      ...(period.start ? { gte: period.start } : {}),
      ...(period.end ? { lte: period.end } : {}),
    };
  }

  const [
    filteredOrders,
    productCount,
    archivedProductCount,
    lowStockCount,
    totalCustomerCount,
    periodCustomerCount,
    savedCardUsers,
    pendingVerify,
    newCustomCount,
    approvedCustomCount,
    unreadMessages,
    waitingStockAlerts,
    allTimeOrderCount,
    settings,
  ] = await Promise.all([
    prisma.order.findMany({
      where: orderWhere,
      select: {
        id: true,
        orderNo: true,
        name: true,
        email: true,
        phone: true,
        city: true,
        paymentMethod: true,
        paymentRef: true,
        paymentStatus: true,
        cardBrand: true,
        cardLast4: true,
        status: true,
        subtotal: true,
        discount: true,
        shipping: true,
        total: true,
        createdAt: true,
        items: {
          select: {
            productId: true,
            name: true,
            price: true,
            quantity: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.product.count({ where: { active: true } }),
    prisma.product.count({ where: { active: false } }),
    prisma.product.count({ where: { active: true, stock: { lte: 5 } } }),
    prisma.user.count({ where: { role: "USER" } }),
    prisma.user.count({ where: customerWhere }),
    prisma.savedCard.count(),
    prisma.order.count({ where: { paymentStatus: "PENDING_VERIFICATION", status: { not: "CANCELLED" } } }),
    prisma.customRequest.count({ where: { status: "NEW" } }),
    prisma.customRequest.count({ where: { status: "APPROVED" } }),
    prisma.contactMessage.count({ where: { read: false } }),
    prisma.stockAlert.count({ where: { notified: false } }),
    prisma.order.count(),
    getStoreSettings(),
  ]);

  const smtpStatus = getSmtpStatus(process.env);
  const summary = summarizeSalesOrders(filteredOrders);
  const visibleOrders = filteredOrders.slice(0, 15);
  const reportQs = buildReportQueryString({
    range: period.range,
    from: period.from,
    to: period.to,
  });
  const ordersPageHref = reportQs ? `/admin/orders?${reportQs}` : "/admin/orders";
  const pdfHref = reportQs ? `/api/admin/sales-report/pdf?${reportQs}` : "/api/admin/sales-report/pdf";
  const pendingInPeriod = summary.byStatus.find((s) => s.status === "PENDING")?.count || 0;
  const deliveredInPeriod = summary.byStatus.find((s) => s.status === "DELIVERED")?.count || 0;

  return (
    <>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Automated Operations Hub</span>
          <h1 style={{ marginTop: "0.25rem" }}>Store overview &amp; sales</h1>
        </div>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <Link href="/admin/settings#email-diagnostics" className="btn btn-ghost btn-sm">
            {smtpStatus.configured ? "✓ Live Email Ready" : "⚠ Test / Setup Email"}
          </Link>
          <Link href="/admin/customize" className="btn btn-ghost btn-sm">
            Customize pages
          </Link>
          <Link href="/admin/products/new" className="btn btn-brass btn-sm" id="admin-add-product">
            + Add product
          </Link>
          <AdminSalesResetButton
            totalOrders={allTimeOrderCount}
            archivedProductCount={archivedProductCount}
          />
        </div>
      </div>

      {/* Date Range Sales Filter & Instant PDF / CSV Report Export */}
      <AdminSalesFilter
        key={`${period.range}-${period.from}-${period.to}`}
        basePath="/admin"
        range={period.range}
        from={period.from}
        to={period.to}
        periodLabel={period.label}
      />

      {/* Live Action Queue — manage 100% of orders, quotes, payments & replies on website */}
      <div className="action-queue">
        <Link href="/admin/orders?paymentStatus=PENDING_VERIFICATION" className={`action-pill ${pendingVerify > 0 ? "urgent" : ""}`}>
          <span>Verify Bank Transfer TIDs</span>
          <strong>{pendingVerify}</strong>
        </Link>
        <Link href="/admin/custom-orders?status=NEW" className={`action-pill ${newCustomCount > 0 ? "urgent" : ""}`}>
          <span>Custom Briefs Awaiting Quote</span>
          <strong>{newCustomCount}</strong>
        </Link>
        <Link href="/admin/custom-orders?status=APPROVED" className={`action-pill ${approvedCustomCount > 0 ? "urgent" : ""}`}>
          <span>Approved Custom Ready to Craft</span>
          <strong>{approvedCustomCount}</strong>
        </Link>
        <Link href="/admin/messages" className={`action-pill ${unreadMessages > 0 ? "urgent" : ""}`}>
          <span>Inquiries Awaiting Email Reply</span>
          <strong>{unreadMessages}</strong>
        </Link>
        <Link href="/admin/products" className={`action-pill ${waitingStockAlerts > 0 ? "urgent" : ""}`}>
          <span>Restock Alert Subscribers</span>
          <strong>{waitingStockAlerts}</strong>
        </Link>
      </div>

      {/* Filtered Sales KPIs */}
      <div className="stats">
        <div className="stat">
          <span>Sales revenue ({period.shortLabel})</span>
          <strong>{formatPKR(summary.grossSales)}</strong>
          <span style={{ display: "block", marginTop: "0.2rem" }}>
            Paid: {formatPKR(summary.paidRevenue)} · Discounts: {formatPKR(summary.discountSum)}
          </span>
        </div>
        <div className="stat">
          <span>Orders ({period.shortLabel})</span>
          <strong>{summary.totalOrders}</strong>
          <span style={{ display: "block", marginTop: "0.2rem" }}>
            {deliveredInPeriod} delivered · {pendingInPeriod} pending · {summary.cancelledOrders} cancelled
          </span>
        </div>
        <div className="stat">
          <span>Avg order &amp; units sold</span>
          <strong>{formatPKR(summary.avgOrderValue)}</strong>
          <span style={{ display: "block", marginTop: "0.2rem" }}>
            {summary.unitsSold} {summary.unitsSold === 1 ? "unit" : "units"} · Shipping: {formatPKR(summary.shippingSum)}
          </span>
        </div>
        <div className="stat">
          <span>Catalog &amp; customers</span>
          <strong>{productCount}</strong>
          <span style={{ display: "block", marginTop: "0.2rem" }}>
            {period.isFiltered
              ? `+${periodCustomerCount} new buyers (${totalCustomerCount} total)`
              : settings.cardPaymentEnabled || savedCardUsers > 0
              ? `${totalCustomerCount} buyers · ${savedCardUsers} saved cards`
              : `${totalCustomerCount} registered buyers`}
          </span>
          {lowStockCount > 0 && (
            <span style={{ color: "var(--warn)", display: "block", marginTop: "0.15rem" }}>
              {lowStockCount} low stock
            </span>
          )}
        </div>
      </div>

      {/* Payment Breakdown & Top Selling Products for the Active Date Range */}
      <div className="sales-breakdown-grid">
        <div className="sales-card">
          <div className="sales-card-head">
            <h3>Sales by payment method</h3>
            <span className="muted" style={{ fontSize: "0.8rem" }}>{summary.activeOrders} active orders</span>
          </div>
          <div style={{ display: "grid", gap: "0.75rem" }}>
            {summary.byPayment.map((pm) => (
              <div key={pm.method} className="sales-pm-row">
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", fontSize: "0.88rem" }}>
                  <span>
                    <strong>{pm.label}</strong>{" "}
                    <span className="muted">({pm.count})</span>
                  </span>
                  <strong className="num">{formatPKR(pm.total)}</strong>
                </div>
                <div className="sales-bar-track" aria-hidden="true">
                  <div className="sales-bar-fill" style={{ width: `${pm.sharePct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="sales-card">
          <div className="sales-card-head">
            <h3>Top selling designs</h3>
            <span className="muted" style={{ fontSize: "0.8rem" }}>{period.shortLabel}</span>
          </div>
          {summary.topProducts.length === 0 ? (
            <p className="muted" style={{ fontSize: "0.9rem", margin: 0 }}>
              No completed or active item sales in this date range yet.
            </p>
          ) : (
            <div style={{ display: "grid", gap: "0.55rem" }}>
              {summary.topProducts.slice(0, 6).map((prod, idx) => (
                <div
                  key={`${prod.name}-${idx}`}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "0.75rem",
                    paddingBottom: "0.5rem",
                    borderBottom: "1px solid var(--line)",
                    fontSize: "0.88rem",
                  }}
                >
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    <span className="muted" style={{ marginRight: "0.45rem" }}>{idx + 1}.</span>
                    <strong>{prod.name}</strong>
                    <span className="muted" style={{ marginLeft: "0.4rem", fontSize: "0.8rem" }}>
                      ×{prod.units}
                    </span>
                  </span>
                  <strong className="num" style={{ flexShrink: 0 }}>{formatPKR(prod.revenue)}</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="admin-head" style={{ marginBottom: "1rem" }}>
        <div>
          <h2 style={{ fontSize: "1.35rem" }}>
            {period.isFiltered ? `Orders in ${period.shortLabel}` : "Recent orders"} ({filteredOrders.length})
          </h2>
        </div>
        <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
          <a href={pdfHref} download className="btn btn-ghost btn-sm">
            <DownloadIcon size={14} /> Full PDF ({filteredOrders.length})
          </a>
          <Link href={ordersPageHref} className="link">
            Manage all orders
          </Link>
        </div>
      </div>

      {visibleOrders.length === 0 ? (
        <div className="empty">
          <h3>No orders in this date range</h3>
          <p className="muted">Try switching to Lifetime, Month, or a wider Custom Date range.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Date</th>
                <th>Customer</th>
                <th>City</th>
                <th>Payment</th>
                <th>Status</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {visibleOrders.map((o) => (
                <tr key={o.id}>
                  <td>
                    <Link href={`/order/${o.orderNo}`} className="link">
                      {o.orderNo}
                    </Link>
                  </td>
                  <td style={{ whiteSpace: "nowrap", fontSize: "0.85rem" }}>
                    {formatPktDate(o.createdAt)}
                  </td>
                  <td>
                    <strong>{o.name}</strong>
                    <div className="muted" style={{ fontSize: "0.8rem" }}>{o.phone}</div>
                  </td>
                  <td>{o.city}</td>
                  <td>
                    {paymentLabel(o.paymentMethod)}
                    {o.cardLast4 && <div className="muted" style={{ fontSize: "0.78rem" }}>{o.cardBrand || "Card"} •••• {o.cardLast4}</div>}
                    {o.paymentRef && !o.cardLast4 && (() => {
                      const bankPay = parseBankPaymentRef(o.paymentRef);
                      return (
                        <div className="muted" style={{ fontSize: "0.78rem", display: "grid", gap: "0.15rem" }}>
                          {bankPay.summary && <span>{bankPay.summary}</span>}
                          {bankPay.receiptUrl && (
                            <a href={bankPay.receiptUrl} target="_blank" rel="noreferrer" className="link" style={{ fontWeight: 700 }}>
                              View Receipt ↗
                            </a>
                          )}
                        </div>
                      );
                    })()}
                  </td>
                  <td>
                    <span className={`badge badge-${o.status}`}>{o.status}</span>
                  </td>
                  <td className="num">
                    <strong>{formatPKR(o.total)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

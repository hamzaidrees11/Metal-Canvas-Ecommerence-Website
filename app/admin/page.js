import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatPKR, paymentLabel } from "@/lib/store";
import { getSmtpStatus } from "@/lib/email";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const [
    orders,
    productCount,
    lowStockCount,
    customerCount,
    savedCardUsers,
    newCustomCount,
    approvedCustomCount,
    unreadMessages,
    waitingStockAlerts,
    recentOrders,
  ] = await Promise.all([
    prisma.order.findMany({ select: { total: true, status: true, paymentStatus: true, paymentMethod: true } }),
    prisma.product.count({ where: { active: true } }),
    prisma.product.count({ where: { active: true, stock: { lte: 5 } } }),
    prisma.user.count({ where: { role: "USER" } }),
    prisma.savedCard.count(),
    prisma.customRequest.count({ where: { status: "NEW" } }),
    prisma.customRequest.count({ where: { status: "APPROVED" } }),
    prisma.contactMessage.count({ where: { read: false } }),
    prisma.stockAlert.count({ where: { notified: false } }),
    prisma.order.findMany({ include: { items: true }, orderBy: { createdAt: "desc" }, take: 8 }),
  ]);

  const smtpStatus = getSmtpStatus(process.env);
  const revenue = orders.filter((o) => o.status !== "CANCELLED").reduce((s, o) => s + o.total, 0);
  const paidRevenue = orders
    .filter((o) => o.status !== "CANCELLED" && o.paymentStatus === "PAID")
    .reduce((s, o) => s + o.total, 0);
  const pending = orders.filter((o) => o.status === "PENDING").length;
  const pendingVerify = orders.filter((o) => o.paymentStatus === "PENDING_VERIFICATION" && o.status !== "CANCELLED").length;
  const cardOrders = orders.filter((o) => o.paymentMethod === "CARD" && o.status !== "CANCELLED").length;

  return (
    <>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Automated Operations Hub</span>
          <h1 style={{ marginTop: "0.25rem" }}>Store overview</h1>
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
        </div>
      </div>

      {/* Live Action Queue — manage 100% of orders, quotes, payments & replies on website */}
      <div className="action-queue">
        <Link href="/admin/orders?paymentStatus=PENDING_VERIFICATION" className={`action-pill ${pendingVerify > 0 ? "urgent" : ""}`}>
          <span>Verify Easypaisa / Bank TIDs</span>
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

      <div className="stats">
        <div className="stat">
          <span>Total revenue</span>
          <strong>{formatPKR(revenue)}</strong>
          <span style={{ display: "block", marginTop: "0.2rem" }}>Paid: {formatPKR(paidRevenue)}</span>
        </div>
        <div className="stat">
          <span>Orders &amp; 1-Click Cards</span>
          <strong>{orders.length}</strong>
          <span style={{ display: "block", marginTop: "0.2rem" }}>
            {pending} pending · {cardOrders} instant card
          </span>
        </div>
        <div className="stat">
          <span>Active designs</span>
          <strong>{productCount}</strong>
          {lowStockCount > 0 && (
            <span style={{ color: "var(--warn)", display: "block", marginTop: "0.2rem" }}>
              {lowStockCount} low stock
            </span>
          )}
        </div>
        <div className="stat">
          <span>Customers &amp; Vault</span>
          <strong>{customerCount}</strong>
          <span style={{ display: "block", marginTop: "0.2rem" }}>
            {savedCardUsers} saved 1-click cards
          </span>
        </div>
      </div>

      <div className="admin-head" style={{ marginBottom: "1rem" }}>
        <h2 style={{ fontSize: "1.35rem" }}>Recent orders</h2>
        <Link href="/admin/orders" className="link">
          Manage all orders
        </Link>
      </div>

      {recentOrders.length === 0 ? (
        <div className="empty">
          <h3>No orders yet</h3>
          <p className="muted">Orders placed via 1-Click Card, COD, Easypaisa, or Bank Transfer appear here automatically.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>City</th>
                <th>Payment</th>
                <th>Status</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {recentOrders.map((o) => (
                <tr key={o.id}>
                  <td>
                    <Link href={`/order/${o.orderNo}`} className="link">
                      {o.orderNo}
                    </Link>
                  </td>
                  <td>
                    <strong>{o.name}</strong>
                    <div className="muted" style={{ fontSize: "0.8rem" }}>{o.phone}</div>
                  </td>
                  <td>{o.city}</td>
                  <td>
                    {paymentLabel(o.paymentMethod)}
                    {o.cardLast4 && <div className="muted" style={{ fontSize: "0.78rem" }}>{o.cardBrand || "Card"} •••• {o.cardLast4}</div>}
                    {o.paymentRef && !o.cardLast4 && <div className="muted" style={{ fontSize: "0.78rem" }}>TID: {o.paymentRef}</div>}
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

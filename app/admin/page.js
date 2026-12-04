import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatPKR, paymentLabel } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const [orders, productCount, lowStockCount, customerCount, newCustomCount, unreadMessages, recentOrders] =
    await Promise.all([
      prisma.order.findMany({ select: { total: true, status: true, paymentStatus: true } }),
      prisma.product.count({ where: { active: true } }),
      prisma.product.count({ where: { active: true, stock: { lte: 5 } } }),
      prisma.user.count({ where: { role: "USER" } }),
      prisma.customRequest.count({ where: { status: "NEW" } }),
      prisma.contactMessage.count({ where: { read: false } }),
      prisma.order.findMany({ include: { items: true }, orderBy: { createdAt: "desc" }, take: 8 }),
    ]);

  const revenue = orders.filter((o) => o.status !== "CANCELLED").reduce((s, o) => s + o.total, 0);
  const paidRevenue = orders
    .filter((o) => o.status !== "CANCELLED" && o.paymentStatus === "PAID")
    .reduce((s, o) => s + o.total, 0);
  const pending = orders.filter((o) => o.status === "PENDING").length;

  return (
    <>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Dashboard</span>
          <h1 style={{ marginTop: "0.25rem" }}>Store overview</h1>
        </div>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <Link href="/admin/customize" className="btn btn-ghost btn-sm">
            Customize pages
          </Link>
          <Link href="/admin/custom-orders" className="btn btn-ghost btn-sm">
            Custom designs {newCustomCount > 0 ? `(${newCustomCount} new)` : ""}
          </Link>
          <Link href="/admin/products/new" className="btn btn-brass btn-sm" id="admin-add-product">
            + Add product
          </Link>
        </div>
      </div>

      <div className="stats">
        <div className="stat">
          <span>Total revenue</span>
          <strong>{formatPKR(revenue)}</strong>
          <span style={{ display: "block", marginTop: "0.2rem" }}>Paid: {formatPKR(paidRevenue)}</span>
        </div>
        <div className="stat">
          <span>Ready-made orders</span>
          <strong>{orders.length}</strong>
          <span style={{ display: "block", marginTop: "0.2rem" }}>{pending} pending</span>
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
          <span>Custom &amp; Inbox</span>
          <strong>{newCustomCount}</strong>
          <span style={{ display: "block", marginTop: "0.2rem" }}>
            new custom · {unreadMessages} unread msgs · {customerCount} users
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
          <p className="muted">Orders placed by customers will appear here.</p>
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
                    {o.paymentRef && <div className="muted" style={{ fontSize: "0.78rem" }}>TID: {o.paymentRef}</div>}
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

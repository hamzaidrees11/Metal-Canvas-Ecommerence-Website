import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { ORDER_STATUSES, formatPKR, paymentLabel } from "@/lib/store";
import OrderStatusControls from "@/components/OrderStatusControls";
import { DownloadIcon, PrinterIcon } from "@/components/Icons";

export const dynamic = "force-dynamic";

export default async function AdminOrdersPage({ searchParams }) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const status = typeof sp.status === "string" ? sp.status : "";
  const paymentStatus = typeof sp.paymentStatus === "string" ? sp.paymentStatus : "";

  const where = {};
  if (status && ORDER_STATUSES.includes(status)) where.status = status;
  if (paymentStatus && ["UNPAID", "PENDING_VERIFICATION", "PAID"].includes(paymentStatus)) {
    where.paymentStatus = paymentStatus;
  }
  if (q) {
    where.OR = [
      { orderNo: { contains: q, mode: "insensitive" } },
      { name: { contains: q, mode: "insensitive" } },
      { phone: { contains: q, mode: "insensitive" } },
      { city: { contains: q, mode: "insensitive" } },
      { trackingNo: { contains: q, mode: "insensitive" } },
    ];
  }

  const orders = await prisma.order.findMany({
    where,
    include: { items: true },
    orderBy: { createdAt: "desc" },
  });

  return (
    <>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Fulfilment</span>
          <h1 style={{ marginTop: "0.25rem" }}>Orders ({orders.length})</h1>
        </div>
        <a href="/api/orders/export" download className="btn btn-ghost btn-sm">
          <DownloadIcon size={16} /> Export CSV
        </a>
      </div>

      <form className="admin-filters" method="get" action="/admin/orders">
        <input
          name="q"
          className="input"
          placeholder="Search order #, name, phone, city…"
          defaultValue={q}
        />
        <select name="status" className="select inline-select" defaultValue={status}>
          <option value="">All statuses</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select name="paymentStatus" className="select inline-select" defaultValue={paymentStatus}>
          <option value="">All payments</option>
          <option value="UNPAID">UNPAID</option>
          <option value="PENDING_VERIFICATION">PENDING VERIFICATION</option>
          <option value="PAID">PAID</option>
        </select>
        <button type="submit" className="btn btn-sm">
          Filter
        </button>
        {(q || status || paymentStatus) && (
          <Link href="/admin/orders" className="btn btn-ghost btn-sm">
            Reset
          </Link>
        )}
      </form>

      {orders.length === 0 ? (
        <div className="empty">
          <h3>No matching orders</h3>
          <p className="muted">Try clearing filters or wait for new customer orders.</p>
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
                    {o.address}, {o.city}, {o.province} {o.postalCode || ""}
                  </dd>
                </div>
                <div>
                  <dt>Payment &amp; Promo</dt>
                  <dd>
                    {paymentLabel(o.paymentMethod)}
                    {o.cardLast4 ? ` (${o.cardBrand || "Card"} •••• ${o.cardLast4})` : ""}{" "}
                    <span className={`badge badge-${o.paymentStatus}`}>{o.paymentStatus.replace("_", " ")}</span>
                    {o.paymentRef && <div className="muted">Ref / TID: {o.paymentRef}</div>}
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
                      <img src={it.image} alt="" />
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

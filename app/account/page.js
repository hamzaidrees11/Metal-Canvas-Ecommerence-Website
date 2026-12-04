import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { formatPKR, paymentLabel } from "@/lib/store";
import LogoutButton from "@/components/LogoutButton";
import AccountProfileForm from "@/components/AccountProfileForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "My account", robots: { index: false } };

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account");

  const [orders, customRequests] = await Promise.all([
    prisma.order.findMany({
      where: { userId: user.id },
      include: { items: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.customRequest.findMany({
      where: { OR: [{ userId: user.id }, { email: user.email }] },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <div className="container" style={{ paddingBottom: "3rem" }}>
      <header className="page-head">
        <span className="eyebrow">Account</span>
        <h1 style={{ marginTop: "0.5rem" }}>Assalam-o-Alaikum, {user.name.split(" ")[0]}</h1>
      </header>

      <div className="account-grid">
        <aside style={{ display: "grid", gap: "1rem", alignContent: "start" }}>
          <div className="panel" style={{ display: "grid", gap: "0.75rem" }}>
            <h2 style={{ fontSize: "1.25rem", margin: 0 }}>Account</h2>
            <div>
              <strong>{user.name}</strong>
              <div className="muted" style={{ fontSize: "0.9rem" }}>{user.email}</div>
              {user.phone && <div className="muted" style={{ fontSize: "0.9rem" }}>{user.phone}</div>}
            </div>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "0.25rem" }}>
              {user.role === "ADMIN" && (
                <Link href="/admin" className="btn btn-sm" id="account-admin">
                  Admin panel
                </Link>
              )}
              <LogoutButton />
            </div>
          </div>

          <AccountProfileForm user={user} />
        </aside>

        <section style={{ display: "grid", gap: "2rem", alignContent: "start" }}>
          <div>
            <h2 style={{ fontSize: "1.5rem", marginBottom: "1.25rem" }}>Order history ({orders.length})</h2>
            {orders.length === 0 ? (
              <div className="empty">
                <h3>No orders yet</h3>
                <p className="muted">When you place an order, you can track its status here.</p>
                <Link href="/shop" className="btn btn-sm">
                  Explore the shop
                </Link>
              </div>
            ) : (
              orders.map((o) => (
                <article className="order-card" key={o.id}>
                  <div className="order-card-head">
                    <div>
                      <Link href={`/order/${o.orderNo}`} className="link">
                        {o.orderNo}
                      </Link>
                      <div className="muted" style={{ fontSize: "0.8rem" }}>
                        {new Date(o.createdAt).toLocaleDateString("en-PK", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}{" "}
                        · {paymentLabel(o.paymentMethod)}
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
                      <span className={`badge badge-${o.paymentStatus}`}>{o.paymentStatus.replace("_", " ")}</span>
                      <span className={`badge badge-${o.status}`}>{o.status}</span>
                      <strong className="price">{formatPKR(o.total)}</strong>
                    </div>
                  </div>
                  <div className="order-card-body">
                    {o.trackingNo && (
                      <div className="demo-box" style={{ padding: "0.5rem 0.75rem", fontSize: "0.86rem" }}>
                        <strong>Courier:</strong> {o.courier || "Courier"} · Tracking #: <strong>{o.trackingNo}</strong>
                      </div>
                    )}
                    {o.items.map((it) => (
                      <div className="mini-line" key={it.id}>
                        <div className="thumb">
                          <img src={it.image} alt="" />
                          <b>{it.quantity}</b>
                        </div>
                        <span>
                          {it.name}
                          {it.variantLabel && <div className="muted" style={{ fontSize: "0.78rem" }}>{it.variantLabel}</div>}
                        </span>
                        <span className="price" style={{ fontSize: "0.9rem" }}>
                          {formatPKR(it.price * it.quantity)}
                        </span>
                      </div>
                    ))}
                    <div className="muted" style={{ fontSize: "0.84rem", paddingTop: "0.4rem", borderTop: "1px solid var(--line)" }}>
                      Deliver to: {o.address}, {o.city}, {o.province}
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>

          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", marginBottom: "1rem", flexWrap: "wrap" }}>
              <h2 style={{ fontSize: "1.5rem", margin: 0 }}>Custom design requests ({customRequests.length})</h2>
              <Link href="/custom-design" className="btn btn-brass btn-sm">
                + New custom design
              </Link>
            </div>
            {customRequests.length === 0 ? (
              <div className="empty">
                <h3>No custom design briefs yet</h3>
                <p className="muted">Want a bespoke shelf, stand, art piece, or partition built to your measurements?</p>
                <Link href="/custom-design" className="btn btn-sm">
                  Open Custom Design Studio
                </Link>
              </div>
            ) : (
              customRequests.map((cr) => (
                <article className="order-card" key={cr.id}>
                  <div className="order-card-head">
                    <div>
                      <strong>{cr.requestNo}</strong> · {cr.itemType}
                      <div className="muted" style={{ fontSize: "0.8rem" }}>
                        {new Date(cr.createdAt).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })}
                        {cr.dimensions ? ` · ${cr.dimensions}` : ""}
                        {cr.finish ? ` · ${cr.finish}` : ""}
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
                      <span className={`badge badge-${cr.status}`}>{cr.status.replace("_", " ")}</span>
                      {cr.quotedPrice ? <strong className="price">Quote: {formatPKR(cr.quotedPrice)}</strong> : null}
                    </div>
                  </div>
                  <div className="order-card-body">
                    <p style={{ margin: 0, fontSize: "0.92rem" }}>{cr.description}</p>
                    {cr.adminNotes && (
                      <div className="demo-box" style={{ padding: "0.55rem 0.75rem", fontSize: "0.86rem" }}>
                        <strong>Workshop note:</strong> {cr.adminNotes}
                      </div>
                    )}
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import { formatPKR, paymentLabel } from "@/lib/store";
import { CheckIcon } from "@/components/Icons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Order confirmed", robots: { index: false } };

export default async function OrderPage({ params, searchParams }) {
  const { orderNo } = await params;
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";

  const [order, user, settings] = await Promise.all([
    prisma.order.findUnique({ where: { orderNo }, include: { items: true } }),
    getCurrentUser(),
    getStoreSettings(),
  ]);
  if (!order) notFound();

  const isAdmin = user?.role === "ADMIN";
  const isOwner = Boolean(order.userId && user?.id === order.userId);
  const hasValidToken = Boolean(order.accessToken && token && token === order.accessToken);

  // Enforce order privacy: only owner, admin, or holder of the secret order access token may view.
  if (!isAdmin && !isOwner && !hasValidToken) {
    return (
      <div className="container" style={{ maxWidth: 640, padding: "4rem 1rem" }}>
        <div className="empty">
          <span className="eyebrow">Order privacy</span>
          <h2>Verify to view order {orderNo}</h2>
          <p className="muted">
            To protect customer details, please log in to your account or verify your phone/email on our Order Tracking page.
          </p>
          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", justifyContent: "center" }}>
            <Link href={`/track?orderNo=${encodeURIComponent(orderNo)}`} className="btn btn-brass btn-sm">
              Track this order
            </Link>
            <Link href="/login" className="btn btn-ghost btn-sm">
              Log in
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const needsVerification = order.paymentStatus === "PENDING_VERIFICATION";

  return (
    <div className="container" style={{ maxWidth: 860 }}>
      <div className="success-hero">
        <div className="success-icon">
          <CheckIcon size={34} />
        </div>
        <span className="eyebrow">Order {order.orderNo}</span>
        <h1 style={{ fontSize: "clamp(2rem, 4vw, 3rem)" }}>Shukriya, {order.name.split(" ")[0]}!</h1>
        <p className="lead">
          {needsVerification
            ? `We've received your order and will verify your ${paymentLabel(order.paymentMethod)} payment shortly.`
            : "Your order has been placed. Please keep the cash ready when our rider arrives."}{" "}
          A confirmation has been emailed to {order.email}.
        </p>
      </div>

      <section className="panel" style={{ marginBottom: "1.5rem" }}>
        <dl className="order-meta">
          <div>
            <dt>Deliver to</dt>
            <dd>
              {order.address}, {order.city}, {order.province} {order.postalCode || ""}
            </dd>
          </div>
          <div>
            <dt>Payment</dt>
            <dd>
              {paymentLabel(order.paymentMethod)}{" "}
              <span className={`badge badge-${order.paymentStatus}`}>{order.paymentStatus.replace("_", " ")}</span>
              {order.paymentRef && <div className="muted">TID: {order.paymentRef}</div>}
            </dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>
              <span className={`badge badge-${order.status}`}>{order.status}</span>
              {order.trackingNo && (
                <div className="muted" style={{ marginTop: "0.25rem" }}>
                  {order.courier || "Courier"}: <strong>{order.trackingNo}</strong>
                </div>
              )}
            </dd>
          </div>
        </dl>
      </section>

      <section className="panel">
        <h2 style={{ fontSize: "1.3rem" }}>Items</h2>
        <div className="mini-lines">
          {order.items.map((i) => (
            <div className="mini-line" key={i.id}>
              <div className="thumb">
                <img src={i.image} alt="" />
                <b>{i.quantity}</b>
              </div>
              <span>
                {i.name}
                {i.variantLabel && <div className="muted" style={{ fontSize: "0.8rem" }}>{i.variantLabel}</div>}
                {i.customText && <div className="muted" style={{ fontSize: "0.8rem" }}>Custom: “{i.customText}”</div>}
                {i.customImage && (
                  <div style={{ marginTop: "0.25rem" }}>
                    <a href={i.customImage} target="_blank" rel="noreferrer" className="link" style={{ fontSize: "0.8rem" }}>
                      View uploaded custom artwork
                    </a>
                  </div>
                )}
              </span>
              <span className="price" style={{ fontSize: "0.9rem" }}>
                {formatPKR(i.price * i.quantity)}
              </span>
            </div>
          ))}
        </div>
        <div className="summary-row">
          <span>Subtotal</span>
          <span>{formatPKR(order.subtotal)}</span>
        </div>
        {order.discount > 0 && (
          <div className="summary-row" style={{ color: "var(--success)" }}>
            <span>Discount ({order.couponCode})</span>
            <span>−{formatPKR(order.discount)}</span>
          </div>
        )}
        <div className="summary-row">
          <span>Delivery</span>
          <span>{order.shipping === 0 ? "Free" : formatPKR(order.shipping)}</span>
        </div>
        <div className="summary-row summary-total">
          <span>Total</span>
          <span>{formatPKR(order.total)}</span>
        </div>
      </section>

      <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", marginTop: "2rem", flexWrap: "wrap" }}>
        <Link href="/shop" className="btn" id="order-continue">
          Continue shopping
        </Link>
        <Link href={`/track?orderNo=${encodeURIComponent(order.orderNo)}`} className="btn btn-ghost">
          Track order status
        </Link>
        <a
          className="btn btn-ghost"
          href={`https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(`Assalam-o-Alaikum, I have a question about Order ${order.orderNo}`)}`}
          target="_blank"
          rel="noreferrer"
        >
          WhatsApp us
        </a>
      </div>
    </div>
  );
}

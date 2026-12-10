import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { courierTrackingUrl, formatPKR, optimizeImageUrl, paymentLabel } from "@/lib/store";
import { parseBankPaymentRef } from "@/lib/payment-validation";
import { CheckIcon } from "@/components/Icons";
import OrderActionsClient from "@/components/OrderActionsClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Order confirmed", robots: { index: false } };

export default async function OrderPage({ params, searchParams }) {
  const { orderNo } = await params;
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";

  const [order, user] = await Promise.all([
    prisma.order.findUnique({ where: { orderNo }, include: { items: true } }),
    getCurrentUser(),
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
  const isCardPaid = order.paymentMethod === "CARD" && order.paymentStatus === "PAID";
  const courierLink = courierTrackingUrl(order.courier, order.trackingNo);

  return (
    <div className="container" style={{ maxWidth: 860, paddingBottom: "3rem" }}>
      <div className="success-hero">
        <div className="success-icon">
          <CheckIcon size={34} />
        </div>
        <span className="eyebrow">Order {order.orderNo}</span>
        <h1 style={{ fontSize: "clamp(2rem, 4vw, 3rem)" }}>Shukriya, {order.name.split(" ")[0]}!</h1>
        <p className="lead">
          {isCardPaid
            ? `Your ${order.cardBrand || "Card"} •••• ${order.cardLast4} payment was authorized instantly and your order is auto-confirmed for our workshop.`
            : needsVerification
            ? `We've received your order and will verify your ${paymentLabel(order.paymentMethod)} transfer online shortly.`
            : "Your order has been placed. Please keep cash ready when our courier arrives."}{" "}
          A receipt has been emailed to {order.email}.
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
              {paymentLabel(order.paymentMethod)}
              {order.cardLast4 ? ` (${order.cardBrand || "Card"} •••• ${order.cardLast4})` : ""}{" "}
              <span className={`badge badge-${order.paymentStatus}`}>{order.paymentStatus.replace("_", " ")}</span>
              {(() => {
                const bankPay = parseBankPaymentRef(order.paymentRef);
                if (!bankPay.summary && !bankPay.receiptUrl) return null;
                return (
                  <div style={{ display: "grid", gap: "0.25rem", marginTop: "0.25rem" }}>
                    {bankPay.summary && <div className="muted">{bankPay.summary}</div>}
                    {bankPay.receiptUrl && (
                      <div>
                        <a
                          href={bankPay.receiptUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="link"
                          style={{ fontSize: "0.84rem", fontWeight: 700 }}
                        >
                          View Uploaded Payment Receipt ↗
                        </a>
                      </div>
                    )}
                  </div>
                );
              })()}
            </dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>
              <span className={`badge badge-${order.status}`}>{order.status}</span>
              {order.trackingNo && (
                <div className="muted" style={{ marginTop: "0.25rem" }}>
                  {order.courier || "Courier"}: <strong>{order.trackingNo}</strong>
                  {courierLink && (
                    <>
                      {" · "}
                      <a href={courierLink} target="_blank" rel="noreferrer" className="link">
                        Track parcel ↗
                      </a>
                    </>
                  )}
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
                <img src={optimizeImageUrl(i.image, 160)} alt="" loading="lazy" decoding="async" />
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

      <OrderActionsClient
        orderNo={order.orderNo}
        accessToken={token}
        status={order.status}
        items={order.items.map((i) => ({
          productId: i.productId,
          name: i.name,
          image: i.image,
          price: i.price,
          quantity: i.quantity,
          variantLabel: i.variantLabel,
          customText: i.customText,
          customImage: i.customImage,
        }))}
      />
    </div>
  );
}

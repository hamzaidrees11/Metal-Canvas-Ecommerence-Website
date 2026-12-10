"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "./CartProvider";
import {
  courierTrackingUrl,
  customPaymentStatusLabel,
  customStatusLabel,
  formatPKR,
  getCustomPaymentState,
  optimizeImageUrl,
  paymentLabel,
} from "@/lib/store";
import { getCustomStageProgress } from "@/lib/custom-stages";
import CustomRequestOnlinePanel from "./CustomRequestOnlinePanel";

export default function AccountOrdersClient({ orders = [], customRequests = [], savedCards = [], settings = {}, brand = null, userEmail = "" }) {
  const router = useRouter();
  const { add } = useCart();
  const [busyOrderNo, setBusyOrderNo] = useState("");
  const [openCustomId, setOpenCustomId] = useState(() => {
    const actionable = customRequests.find((c) => {
      const p = getCustomPaymentState(c);
      return p.canPayAdvance || p.requiresBalanceNow;
    });
    if (actionable) return actionable.id;
    return customRequests.length === 1 ? customRequests[0].id : null;
  });
  const [err, setErr] = useState("");

  function reorder(order) {
    for (const it of order.items) {
      add(
        {
          id: it.productId,
          slug: "",
          name: it.name,
          price: it.price,
          image: it.image,
          stock: 20,
          variantLabel: it.variantLabel || null,
          customText: it.customText || "",
          customImage: it.customImage || "",
        },
        it.quantity
      );
    }
    router.push("/checkout");
  }

  async function cancelOrder(orderNo) {
    if (!confirm(`Cancel pending order ${orderNo}? Reserved items will return to stock.`)) return;
    setBusyOrderNo(orderNo);
    setErr("");
    try {
      const res = await fetch("/api/orders/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNo }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "Could not cancel order.");
        return;
      }
      router.refresh();
    } finally {
      setBusyOrderNo("");
    }
  }

  return (
    <section style={{ display: "grid", gap: "2rem", alignContent: "start" }}>
      {err && <div className="alert alert-error">{err}</div>}

      <div>
        <h2 style={{ fontSize: "1.5rem", marginBottom: "1.25rem" }}>Order history ({orders.length})</h2>
        {orders.length === 0 ? (
          <div className="empty">
            <h3>No orders yet</h3>
            <p className="muted">When you place an order, you can track, reorder, or download invoices here.</p>
            <Link href="/shop" className="btn btn-sm">
              Explore the shop
            </Link>
          </div>
        ) : (
          orders.map((o) => {
            const courierLink = courierTrackingUrl(o.courier, o.trackingNo);
            return (
              <article className="order-card" key={o.id}>
                <div className="order-card-head">
                  <div>
                    <Link href={`/order/${o.orderNo}`} className="link">
                      <strong>{o.orderNo}</strong>
                    </Link>
                    <div className="muted" style={{ fontSize: "0.8rem" }}>
                      {new Date(o.createdAt).toLocaleDateString("en-PK", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}{" "}
                      · {paymentLabel(o.paymentMethod)}
                      {o.cardLast4 ? ` (${o.cardBrand || "Card"} •••• ${o.cardLast4})` : ""}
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
                  {o.items.map((it) => (
                    <div className="mini-line" key={it.id}>
                      <div className="thumb">
                        <img src={optimizeImageUrl(it.image, 160)} alt="" loading="lazy" decoding="async" />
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
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "0.5rem",
                      paddingTop: "0.6rem",
                      borderTop: "1px solid var(--line)",
                    }}
                  >
                    <span className="muted" style={{ fontSize: "0.82rem" }}>
                      Deliver to: {o.address}, {o.city}, {o.province}
                    </span>
                    <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                      <Link href={`/order/${o.orderNo}`} className="btn btn-ghost btn-sm">
                        Receipt / Invoice
                      </Link>
                      <button type="button" className="btn btn-brass btn-sm" onClick={() => reorder(o)}>
                        ⚡ 1-Click Reorder
                      </button>
                      {o.status === "PENDING" && (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={busyOrderNo === o.orderNo}
                          onClick={() => cancelOrder(o.orderNo)}
                        >
                          {busyOrderNo === o.orderNo ? "Cancelling…" : "Cancel"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })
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
            <p className="muted">Submit a bespoke shelf, stand, art piece, or partition brief — review proofs, pay &amp; message online.</p>
            <Link href="/custom-design" className="btn btn-sm">
              Open Custom Design Studio
            </Link>
          </div>
        ) : (
          <div style={{ display: "grid", gap: "1rem" }}>
            {customRequests.map((cr) => {
              const isOpen = openCustomId === cr.id;
              const stage = getCustomStageProgress(cr);
              const pay = stage.pay;
              const needsAction = pay.canPayAdvance || pay.requiresBalanceNow;
              const ctaLabel = isOpen
                ? "Hide Tracker ↑"
                : pay.canPayAdvance
                ? `Pay 60% Advance (${formatPKR(pay.advanceAmount)})`
                : pay.requiresBalanceNow
                ? `Pay 40% Balance (${formatPKR(pay.balanceAmount)})`
                : "Track Stage & Receipt ↓";
              return (
                <div key={cr.id} style={{ display: "grid", gap: "0.65rem" }}>
                  <article className={`account-custom-card ${needsAction ? "needs-attention" : ""}`}>
                    <div className="account-custom-card-top">
                      <div>
                        <div className="custom-admin-ref-row">
                          <span className="custom-ref-chip">{cr.requestNo}</span>
                          <span className={`badge badge-${cr.status}`}>{customStatusLabel(cr.status)}</span>
                          {cr.paymentStatus && cr.paymentStatus !== "UNPAID" && (
                            <span className={`badge badge-${cr.paymentStatus}`}>
                              {customPaymentStatusLabel(cr.paymentStatus)}
                            </span>
                          )}
                        </div>
                        <h3 style={{ margin: "0.35rem 0 0.15rem", fontSize: "1.08rem" }}>{cr.itemType}</h3>
                        <div className="muted" style={{ fontSize: "0.82rem" }}>
                          Submitted {new Date(cr.createdAt).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })}
                          {" · "}
                          {cr.city}
                          {cr.messages?.length ? ` · ${cr.messages.length} message${cr.messages.length > 1 ? "s" : ""}` : ""}
                        </div>
                      </div>

                      <div className="account-custom-card-actions">
                        {cr.quotedPrice ? <strong className="price">{formatPKR(cr.quotedPrice)}</strong> : null}
                        <Link
                          href={`/track?orderNo=${encodeURIComponent(cr.requestNo)}`}
                          className="btn btn-ghost btn-sm"
                        >
                          Live Track ↗
                        </Link>
                        <button
                          type="button"
                          className={`btn btn-sm ${needsAction ? "btn-brass" : "btn-ghost"}`}
                          onClick={() => setOpenCustomId(isOpen ? null : cr.id)}
                        >
                          {ctaLabel}
                        </button>
                      </div>
                    </div>

                    {!stage.isDeclined && (
                      <div className="account-custom-mini-progress">
                        <div className="custom-progress-meta" style={{ fontSize: "0.78rem" }}>
                          <span>
                            <strong>Stage {stage.stepIndex + 1} of {stage.totalSteps}:</strong> {stage.customerHeadline}
                          </span>
                          <span className="num" style={{ fontWeight: 700, color: "var(--brass-dark)" }}>
                            {stage.percent}%
                          </span>
                        </div>
                        <div className="custom-progress-track">
                          <div className="custom-progress-fill" style={{ width: `${stage.percent}%` }} />
                        </div>
                      </div>
                    )}
                  </article>

                  {isOpen && (
                    <CustomRequestOnlinePanel
                      initialRequest={cr}
                      contact={userEmail}
                      savedCards={savedCards}
                      settings={settings}
                      brand={brand}
                      loggedIn
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

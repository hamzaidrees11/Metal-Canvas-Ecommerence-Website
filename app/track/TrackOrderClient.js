"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { courierTrackingUrl, customStatusLabel, formatPKR, optimizeImageUrl, paymentLabel } from "@/lib/store";
import { parseBankPaymentRef } from "@/lib/payment-validation";
import CustomRequestOnlinePanel from "@/components/CustomRequestOnlinePanel";

const ORDER_STEPS = [
  { key: "PENDING", label: "Order Received", desc: "Awaiting confirmation" },
  { key: "CONFIRMED", label: "In Workshop", desc: "Cutting & finishing" },
  { key: "SHIPPED", label: "Dispatched", desc: "With courier" },
  { key: "DELIVERED", label: "Delivered", desc: "Enjoy your art" },
];

export default function TrackOrderClient({
  initialOrderNo = "",
  initialContact = "",
  myCustomRequests = [],
  savedCards = [],
  settings = {},
  brand = null,
  loggedIn = false,
}) {
  const [orderNo, setOrderNo] = useState(initialOrderNo);
  const [contact, setContact] = useState(initialContact);
  const [order, setOrder] = useState(null);
  const [customReq, setCustomReq] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const autoRanRef = useRef(false);

  const runLookup = useCallback(async (targetNo, targetContact) => {
    const cleanNo = String(targetNo || "").trim();
    const cleanContact = String(targetContact || "").trim();
    if (!cleanNo || !cleanContact) return;
    setError("");
    setOrder(null);
    setCustomReq(null);
    setLoading(true);
    try {
      const res = await fetch("/api/orders/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNo: cleanNo, contact: cleanContact }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not find order.");
      } else if (data.kind === "custom" && data.customRequest) {
        setCustomReq(data.customRequest);
      } else {
        setOrder(data.order);
      }
    } catch {
      setError("Network error while looking up your order. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (autoRanRef.current) return;
    if (!initialOrderNo || !initialContact) return;
    const timer = setTimeout(() => {
      autoRanRef.current = true;
      runLookup(initialOrderNo, initialContact);
    }, 0);
    return () => clearTimeout(timer);
  }, [initialOrderNo, initialContact, runLookup]);

  async function lookup(e) {
    e.preventDefault();
    await runLookup(orderNo, contact);
  }

  async function cancelPendingOrder() {
    if (!order || !confirm(`Cancel pending order ${order.orderNo}? Inventory will be released immediately.`)) return;
    setCancelBusy(true);
    setError("");
    try {
      const res = await fetch("/api/orders/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNo: order.orderNo, contact }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not cancel order.");
        return;
      }
      setOrder((prev) => ({ ...prev, status: "CANCELLED", canCancel: false }));
    } finally {
      setCancelBusy(false);
    }
  }

  const currentOrderIdx = order ? ORDER_STEPS.findIndex((s) => s.key === order.status) : -1;
  const courierLink = order ? courierTrackingUrl(order.courier, order.trackingNo) : null;

  return (
    <div style={{ paddingBottom: "3rem", display: "grid", gap: "1.5rem" }}>
      {/* 1-Click Quick-Track Bar for Logged-In Customers with Custom Requests */}
      {myCustomRequests.length > 0 && (
        <section className="panel quick-track-bar" aria-label="Your recent custom design orders">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
            <div>
              <span className="eyebrow">1-Click Custom Design Tracking</span>
              <h2 style={{ margin: "0.15rem 0 0", fontSize: "1.1rem" }}>Your Custom Orders ({myCustomRequests.length})</h2>
            </div>
            <Link href="/account" className="link" style={{ fontSize: "0.86rem" }}>
              Open My Account →
            </Link>
          </div>
          <div className="quick-track-grid">
            {myCustomRequests.map((cr) => {
              const isSelected = customReq?.requestNo === cr.requestNo;
              return (
                <button
                  key={cr.requestNo}
                  type="button"
                  className={`quick-track-tile ${isSelected ? "is-active" : ""}`}
                  onClick={() => {
                    setOrderNo(cr.requestNo);
                    const nextContact = contact || initialContact;
                    setContact(nextContact);
                    runLookup(cr.requestNo, nextContact);
                  }}
                >
                  <div className="quick-track-tile-top">
                    <strong>{cr.requestNo}</strong>
                    <span className={`badge badge-${cr.status}`}>{customStatusLabel(cr.status)}</span>
                  </div>
                  <div className="quick-track-tile-name">{cr.itemType}</div>
                  <div className="muted" style={{ fontSize: "0.78rem" }}>
                    {cr.quotedPrice ? formatPKR(cr.quotedPrice) : "Awaiting Official Receipt"}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <form className="panel" onSubmit={lookup}>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="track-no">Order # or Custom Request # *</label>
            <input
              id="track-no"
              className="input"
              required
              placeholder="e.g. MC-261204-A1B2C3, CR-261204-A1B2, or FB-261216-A1B2"
              value={orderNo}
              onChange={(e) => setOrderNo(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="track-contact">Mobile number or Email *</label>
            <input
              id="track-contact"
              className="input"
              required
              placeholder="03001234567 or you@example.com"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
            />
          </div>
        </div>
        {error && (
          <div className="alert alert-error" role="alert" style={{ marginTop: "1rem" }}>
            {error}
          </div>
        )}
        <button type="submit" className="btn btn-brass" style={{ marginTop: "1.1rem" }} disabled={loading} id="track-submit">
          {loading ? "Looking up…" : "Track order / request"}
        </button>
      </form>

      {customReq && (
        <CustomRequestOnlinePanel
          key={customReq.requestNo}
          initialRequest={customReq}
          contact={contact}
          savedCards={savedCards}
          settings={settings}
          brand={brand}
          loggedIn={loggedIn}
          onUpdated={(next) => setCustomReq(next)}
        />
      )}

      {order && (
        <div className="panel" style={{ display: "grid", gap: "1.25rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
            <div>
              <span className="eyebrow">Order {order.orderNo}</span>
              <h2 style={{ margin: "0.25rem 0 0", fontSize: "1.5rem" }}>{order.name}</h2>
              <div className="muted" style={{ fontSize: "0.86rem" }}>
                Placed {new Date(order.createdAt).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })} ·{" "}
                {order.city}, {order.province}
              </div>
            </div>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
              <span className={`badge badge-${order.paymentStatus}`}>{order.paymentStatus.replace("_", " ")}</span>
              <span className={`badge badge-${order.status}`}>{order.status}</span>
              {order.canCancel && (
                <button type="button" className="btn btn-danger btn-sm" disabled={cancelBusy} onClick={cancelPendingOrder}>
                  {cancelBusy ? "Cancelling…" : "Cancel order"}
                </button>
              )}
            </div>
          </div>

          {order.status === "CANCELLED" ? (
            <div className="alert alert-error">
              This order was cancelled. Need help?{" "}
              <Link href="/contact" className="link">Submit a support message online</Link>.
            </div>
          ) : (
            <div className="timeline">
              {ORDER_STEPS.map((step, idx) => (
                <div key={step.key} className={`timeline-step ${idx <= currentOrderIdx ? "done" : ""}`}>
                  <strong>{step.label}</strong>
                  <span>{step.desc}</span>
                </div>
              ))}
            </div>
          )}

          {order.trackingNo && (
            <div className="demo-box">
              <strong>Courier dispatch:</strong> {order.courier || "Courier"} · Tracking #{" "}
              <strong>{order.trackingNo}</strong>
              {courierLink && (
                <>
                  {" · "}
                  <a href={courierLink} target="_blank" rel="noreferrer" className="link">
                    Track live with {order.courier} ↗
                  </a>
                </>
              )}
            </div>
          )}

          <div className="mini-lines">
            {order.items.map((it) => (
              <div className="mini-line" key={it.id}>
                <div className="thumb">
                  <img src={optimizeImageUrl(it.image, 160)} alt="" loading="lazy" decoding="async" />
                  <b>{it.quantity}</b>
                </div>
                <span>
                  {it.name}
                  {it.variantLabel && <div className="muted" style={{ fontSize: "0.8rem" }}>{it.variantLabel}</div>}
                </span>
                <span className="price" style={{ fontSize: "0.9rem" }}>
                  {formatPKR(it.price * it.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div style={{ borderTop: "1px solid var(--line)", paddingTop: "0.75rem" }}>
            <div className="summary-row">
              <span>Payment method</span>
              <span>
                {paymentLabel(order.paymentMethod)}
                {order.cardLast4 ? ` (${order.cardBrand || "Card"} •••• ${order.cardLast4})` : ""}
              </span>
            </div>
            {order.paymentRef && !order.cardLast4 && (() => {
              const bankPay = parseBankPaymentRef(order.paymentRef);
              if (!bankPay.summary && !bankPay.receiptUrl) return null;
              return (
                <div className="summary-row" style={{ alignItems: "flex-start", gap: "0.5rem", flexWrap: "wrap" }}>
                  <span>Payment receipt</span>
                  <span style={{ textAlign: "right" }}>
                    {bankPay.summary && <div className="muted" style={{ fontSize: "0.82rem" }}>{bankPay.summary}</div>}
                    {bankPay.receiptUrl && (
                      <a href={bankPay.receiptUrl} target="_blank" rel="noreferrer" className="link" style={{ fontSize: "0.82rem", fontWeight: 700 }}>
                        View Uploaded Payment Receipt ↗
                      </a>
                    )}
                  </span>
                </div>
              );
            })()}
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
          </div>
        </div>
      )}
    </div>
  );
}

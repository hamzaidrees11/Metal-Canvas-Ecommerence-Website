"use client";

import { useState } from "react";
import { formatPKR, paymentLabel } from "@/lib/store";

const ORDER_STEPS = [
  { key: "PENDING", label: "Order Received", desc: "Awaiting confirmation" },
  { key: "CONFIRMED", label: "In Workshop", desc: "Cutting & finishing" },
  { key: "SHIPPED", label: "Dispatched", desc: "With courier" },
  { key: "DELIVERED", label: "Delivered", desc: "Enjoy your art" },
];

const CUSTOM_STEPS = [
  { key: "NEW", label: "Brief Received", desc: "Reviewing specs" },
  { key: "QUOTED", label: "Quote Sent", desc: "PKR price & proof" },
  { key: "APPROVED", label: "Approved", desc: "Ready to craft" },
  { key: "IN_PRODUCTION", label: "In Workshop", desc: "Cutting & welding" },
  { key: "COMPLETED", label: "Completed", desc: "Ready / dispatched" },
];

export default function TrackOrderClient({ initialOrderNo = "" }) {
  const [orderNo, setOrderNo] = useState(initialOrderNo);
  const [contact, setContact] = useState("");
  const [order, setOrder] = useState(null);
  const [customReq, setCustomReq] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function lookup(e) {
    e.preventDefault();
    setError("");
    setOrder(null);
    setCustomReq(null);
    setLoading(true);
    try {
      const res = await fetch("/api/orders/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNo, contact }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not find order.");
      } else if (data.kind === "custom" && data.customRequest) {
        setCustomReq(data.customRequest);
      } else {
        setOrder(data.order);
      }
    } finally {
      setLoading(false);
    }
  }

  const currentOrderIdx = order ? ORDER_STEPS.findIndex((s) => s.key === order.status) : -1;
  const currentCustomIdx = customReq ? CUSTOM_STEPS.findIndex((s) => s.key === customReq.status) : -1;

  return (
    <div style={{ paddingBottom: "3rem", display: "grid", gap: "1.5rem" }}>
      <form className="panel" onSubmit={lookup}>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="track-no">Order # or Custom Request # *</label>
            <input
              id="track-no"
              className="input"
              required
              placeholder="e.g. MC-261204-A1B2C3 or CR-261204-A1B2"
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
        <div className="panel" style={{ display: "grid", gap: "1.25rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
            <div>
              <span className="eyebrow">Custom Design {customReq.requestNo}</span>
              <h2 style={{ margin: "0.25rem 0 0", fontSize: "1.5rem" }}>{customReq.itemType}</h2>
              <div className="muted" style={{ fontSize: "0.86rem" }}>
                {customReq.name} · {customReq.city} · Submitted{" "}
                {new Date(customReq.createdAt).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })}
              </div>
            </div>
            <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
              <span className={`badge badge-${customReq.status}`}>{customReq.status.replace("_", " ")}</span>
              {customReq.quotedPrice ? <strong className="price">Quote: {formatPKR(customReq.quotedPrice)}</strong> : null}
            </div>
          </div>

          {customReq.status === "DECLINED" ? (
            <div className="alert alert-error">This custom design request was declined or closed. Contact us on WhatsApp to revise specs.</div>
          ) : (
            <div className="timeline" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))" }}>
              {CUSTOM_STEPS.map((step, idx) => (
                <div key={step.key} className={`timeline-step ${idx <= currentCustomIdx ? "done" : ""}`}>
                  <strong>{step.label}</strong>
                  <span>{step.desc}</span>
                </div>
              ))}
            </div>
          )}

          <div className="order-meta">
            <div>
              <dt>Dimensions</dt>
              <dd>{customReq.dimensions || "To be advised"}</dd>
            </div>
            <div>
              <dt>Finish</dt>
              <dd>{customReq.finish || "Standard"}</dd>
            </div>
            <div>
              <dt>Quantity</dt>
              <dd>{customReq.quantity}</dd>
            </div>
          </div>

          <div className="demo-box">
            <strong>Your design brief:</strong> {customReq.description}
          </div>

          {customReq.adminNotes && (
            <div className="alert alert-success">
              <strong>Workshop quote note:</strong> {customReq.adminNotes}
            </div>
          )}
        </div>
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
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <span className={`badge badge-${order.paymentStatus}`}>{order.paymentStatus.replace("_", " ")}</span>
              <span className={`badge badge-${order.status}`}>{order.status}</span>
            </div>
          </div>

          {order.status === "CANCELLED" ? (
            <div className="alert alert-error">This order was cancelled. Contact us on WhatsApp if you need help.</div>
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
            </div>
          )}

          <div className="mini-lines">
            {order.items.map((it) => (
              <div className="mini-line" key={it.id}>
                <div className="thumb">
                  <img src={it.image} alt="" />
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
              <span>{paymentLabel(order.paymentMethod)}</span>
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
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { formatPKR, paymentLabel } from "@/lib/store";

const STEPS = [
  { key: "PENDING", label: "Order Received", desc: "Awaiting confirmation" },
  { key: "CONFIRMED", label: "In Workshop", desc: "Cutting & finishing" },
  { key: "SHIPPED", label: "Dispatched", desc: "With courier" },
  { key: "DELIVERED", label: "Delivered", desc: "Enjoy your art" },
];

export default function TrackOrderClient({ initialOrderNo = "" }) {
  const [orderNo, setOrderNo] = useState(initialOrderNo);
  const [contact, setContact] = useState("");
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function lookup(e) {
    e.preventDefault();
    setError("");
    setOrder(null);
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
      } else {
        setOrder(data.order);
      }
    } finally {
      setLoading(false);
    }
  }

  const currentIdx = order ? STEPS.findIndex((s) => s.key === order.status) : -1;

  return (
    <div style={{ paddingBottom: "3rem", display: "grid", gap: "1.5rem" }}>
      <form className="panel" onSubmit={lookup}>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="track-no">Order number *</label>
            <input
              id="track-no"
              className="input"
              required
              placeholder="e.g. MC-261204-A1B2C3"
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
          {loading ? "Looking up…" : "Track order"}
        </button>
      </form>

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
              {STEPS.map((step, idx) => (
                <div key={step.key} className={`timeline-step ${idx <= currentIdx ? "done" : ""}`}>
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

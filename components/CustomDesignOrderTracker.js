"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import CustomRequestOnlinePanel from "@/components/CustomRequestOnlinePanel";

export default function CustomDesignOrderTracker({
  initialOrderNo = "",
  defaultContact = "",
  settings = {},
  loggedIn = true,
}) {
  const [orderNo, setOrderNo] = useState(initialOrderNo);
  const [contact, setContact] = useState(defaultContact);
  const [customReq, setCustomReq] = useState(null);
  const [regularOrderNo, setRegularOrderNo] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const autoRanRef = useRef(false);

  const runTrack = useCallback(async (rawNo, rawContact) => {
    const cleanNo = String(rawNo || "").trim().toUpperCase();
    const cleanContact = String(rawContact || "").trim();
    if (!cleanNo) {
      setError("Please enter your Order No (e.g. CR-261216-A1B2 or FB-1001).");
      return;
    }

    setError("");
    setRegularOrderNo("");
    setLoading(true);
    try {
      const res = await fetch("/api/orders/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNo: cleanNo, contact: cleanContact }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCustomReq(null);
        setError(data.error || "Order not found. Please double-check your Order No and mobile number.");
      } else if (data.kind === "custom" && data.customRequest) {
        setCustomReq(data.customRequest);
      } else if (data.kind === "order" && data.order) {
        setCustomReq(null);
        setRegularOrderNo(data.order.orderNo);
      }
    } catch {
      setError("Network error while looking up your order. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (autoRanRef.current || !initialOrderNo) return;
    autoRanRef.current = true;
    runTrack(initialOrderNo, defaultContact);
  }, [initialOrderNo, defaultContact, runTrack]);

  function onSubmit(e) {
    e.preventDefault();
    runTrack(orderNo, contact);
  }

  return (
    <section className="custom-inline-tracker panel" id="custom-design-order-tracker" aria-label="Track custom order by Order No">
      <div className="custom-inline-tracker-head">
        <div>
          <span className="eyebrow">Track Your Order</span>
          <h2 style={{ margin: "0.2rem 0 0", fontSize: "1.15rem" }}>
            Already have a Custom or Facebook Order No? Track it here
          </h2>
        </div>
        {customReq && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setCustomReq(null);
              setError("");
            }}
          >
            Close Result ×
          </button>
        )}
      </div>

      <form className="custom-inline-tracker-form" id="custom-design-track-form" onSubmit={onSubmit} noValidate>
        <div className="field">
          <label htmlFor="cd-track-order-no">Order No *</label>
          <input
            id="cd-track-order-no"
            type="text"
            className="input"
            required
            placeholder="e.g. FB-261216-A1B2 or CR-261216-A1B2"
            value={orderNo}
            onChange={(e) => {
              setOrderNo(e.target.value.toUpperCase());
              if (error) setError("");
            }}
          />
        </div>
        <div className="field">
          <label htmlFor="cd-track-contact">Mobile Number or Email (used on order)</label>
          <input
            id="cd-track-contact"
            type="text"
            className="input"
            placeholder="03001234567 or email"
            value={contact}
            onChange={(e) => {
              setContact(e.target.value);
              if (error) setError("");
            }}
          />
        </div>
        <button
          type="submit"
          className="btn btn-brass"
          id="cd-track-submit"
          disabled={loading}
          style={{ alignSelf: "end", height: 44 }}
        >
          {loading ? "Tracking…" : "Track Order"}
        </button>
      </form>

      {error && (
        <div className="alert alert-error" role="alert" style={{ marginTop: "0.8rem" }}>
          {error}
        </div>
      )}

      {regularOrderNo && (
        <div className="demo-box" style={{ marginTop: "0.8rem", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
          <span>
            <strong>{regularOrderNo}</strong> is a ready-made store order.
          </span>
          <Link href={`/track?orderNo=${encodeURIComponent(regularOrderNo)}`} className="btn btn-brass btn-sm">
            View Store Order Status →
          </Link>
        </div>
      )}

      {customReq && (
        <div style={{ marginTop: "1rem" }}>
          <CustomRequestOnlinePanel
            key={customReq.requestNo}
            initialRequest={customReq}
            contact={contact || customReq.phone || customReq.email || ""}
            settings={settings}
            loggedIn={loggedIn}
            onUpdated={(next) => setCustomReq(next)}
          />
        </div>
      )}
    </section>
  );
}

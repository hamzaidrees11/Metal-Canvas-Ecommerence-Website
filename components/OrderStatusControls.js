"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { COURIERS, ORDER_STATUSES } from "@/lib/store";

const PAYMENT_STATUSES = ["UNPAID", "PENDING_VERIFICATION", "PAID"];

export default function OrderStatusControls({ id, status, paymentStatus, courier = "", trackingNo = "" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [cVal, setCVal] = useState(courier || "");
  const [tVal, setTVal] = useState(trackingNo || "");
  const [savedTrack, setSavedTrack] = useState(false);

  async function patch(body) {
    setBusy(true);
    setErr("");
    setSavedTrack(false);
    const res = await fetch(`/api/orders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setErr(data.error || "Update failed.");
      return false;
    }
    router.refresh();
    return true;
  }

  return (
    <div style={{ display: "grid", gap: "0.5rem" }}>
      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
        <select
          className="select inline-select"
          aria-label="Order status"
          value={status}
          disabled={busy}
          onChange={(e) => patch({ status: e.target.value })}
          id={`order-status-${id}`}
        >
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          className="select inline-select"
          aria-label="Payment status"
          value={paymentStatus}
          disabled={busy}
          onChange={(e) => patch({ paymentStatus: e.target.value })}
          id={`order-payment-${id}`}
        >
          {PAYMENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace("_", " ")}
            </option>
          ))}
        </select>
      </div>

      <form
        style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", alignItems: "center" }}
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await patch({ courier: cVal, trackingNo: tVal });
          if (ok) setSavedTrack(true);
        }}
      >
        <select
          className="select inline-select"
          aria-label="Courier"
          value={cVal}
          onChange={(e) => setCVal(e.target.value)}
        >
          <option value="">Courier…</option>
          {COURIERS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <input
          type="text"
          className="input"
          style={{ width: 155, padding: "0.35rem 0.6rem", fontSize: "0.82rem" }}
          placeholder="Tracking #"
          value={tVal}
          onChange={(e) => setTVal(e.target.value)}
          aria-label="Tracking number"
        />
        <button type="submit" className="btn btn-ghost btn-sm" disabled={busy}>
          Save tracking
        </button>
        {savedTrack && <span style={{ color: "var(--success)", fontSize: "0.8rem" }}>Saved ✓</span>}
      </form>

      {err && <div className="alert alert-error" style={{ padding: "0.4rem 0.65rem", fontSize: "0.82rem" }}>{err}</div>}
    </div>
  );
}

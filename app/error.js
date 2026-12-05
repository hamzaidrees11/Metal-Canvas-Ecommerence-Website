"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function RouteError({ error, reset }) {
  useEffect(() => {
    console.error("[Metal Canvas route error]", error?.digest || error?.message || error);
  }, [error]);

  return (
    <div className="container" style={{ maxWidth: 640, padding: "4rem 1rem" }}>
      <div className="empty">
        <span className="eyebrow">Temporary Connection Issue</span>
        <h1 style={{ fontSize: "1.9rem", marginTop: "0.35rem" }}>Something hiccuped</h1>
        <p className="muted">
          We couldn&apos;t load this page cleanly — usually a brief network or database wake-up delay. Your cart and orders are safe.
        </p>
        <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap", marginTop: "0.5rem" }}>
          <button type="button" className="btn btn-brass" onClick={() => reset()}>
            Try again
          </button>
          <Link href="/" className="btn btn-ghost">
            Go to Home
          </Link>
          <Link href="/track" className="btn btn-ghost">
            Track order
          </Link>
        </div>
      </div>
    </div>
  );
}

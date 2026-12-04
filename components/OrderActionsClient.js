"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "./CartProvider";

export default function OrderActionsClient({ orderNo, accessToken = "", status, items = [] }) {
  const router = useRouter();
  const { add } = useCart();
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState("");

  async function cancelOrder() {
    if (!confirm(`Cancel pending order ${orderNo}?`)) return;
    setCancelling(true);
    setError("");
    try {
      const res = await fetch("/api/orders/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNo, accessToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not cancel order.");
        return;
      }
      router.refresh();
    } finally {
      setCancelling(false);
    }
  }

  function reorder() {
    for (const it of items) {
      add(
        {
          id: it.productId,
          slug: it.slug || "",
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

  return (
    <div style={{ display: "grid", gap: "0.75rem", marginTop: "2rem" }} className="no-print">
      {error && <div className="alert alert-error">{error}</div>}
      <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap" }}>
        <Link href="/shop" className="btn" id="order-continue">
          Continue shopping
        </Link>
        <button type="button" className="btn btn-brass" onClick={() => window.print()}>
          Print / Save Invoice
        </button>
        {items.length > 0 && (
          <button type="button" className="btn btn-ghost" onClick={reorder}>
            ⚡ 1-Click Reorder
          </button>
        )}
        <Link href={`/track?orderNo=${encodeURIComponent(orderNo)}`} className="btn btn-ghost">
          Track status
        </Link>
        {status === "PENDING" && (
          <button type="button" className="btn btn-danger" disabled={cancelling} onClick={cancelOrder}>
            {cancelling ? "Cancelling…" : "Cancel order"}
          </button>
        )}
        <Link href="/contact" className="btn btn-ghost">
          Contact support
        </Link>
      </div>
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { fetchJson } from "@/lib/fetch-safe";

export default function AdminReviewsClient({ reviews }) {
  const router = useRouter();

  async function toggle(r) {
    await fetchJson(`/api/reviews/${r.id}`, {
      method: "PATCH",
      body: JSON.stringify({ approved: !r.approved }),
    });
    router.refresh();
  }

  async function remove(r) {
    if (!confirm("Delete this review permanently?")) return;
    await fetchJson(`/api/reviews/${r.id}`, { method: "DELETE" });
    router.refresh();
  }

  if (reviews.length === 0) {
    return (
      <div className="empty">
        <h3>No reviews yet</h3>
        <p className="muted">Customer product reviews will appear here for moderation.</p>
      </div>
    );
  }

  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Product</th>
            <th>Reviewer</th>
            <th>Rating &amp; Comment</th>
            <th>State</th>
            <th style={{ textAlign: "right" }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {reviews.map((r) => (
            <tr key={r.id}>
              <td>
                <Link href={`/product/${r.product.slug}`} className="link">
                  {r.product.name}
                </Link>
              </td>
              <td>
                <strong>{r.name}</strong>
                {r.city && <div className="muted" style={{ fontSize: "0.8rem" }}>{r.city}</div>}
                {r.verifiedPurchase !== false && (
                  <span className="badge badge-PAID" style={{ marginTop: "0.25rem", fontSize: "0.68rem" }}>
                    ✓ Verified Buyer
                  </span>
                )}
              </td>
              <td style={{ maxWidth: 360 }}>
                <div className="stars">{"★".repeat(r.rating)}</div>
                <div style={{ fontSize: "0.88rem" }}>{r.comment}</div>
              </td>
              <td>
                <span className={`badge ${r.approved ? "badge-DELIVERED" : "badge-CANCELLED"}`}>
                  {r.approved ? "Visible" : "Hidden"}
                </span>
              </td>
              <td>
                <div className="row-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggle(r)}>
                    {r.approved ? "Hide" : "Approve"}
                  </button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(r)}>
                    Delete
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { fetchJson } from "@/lib/fetch-safe";
import { sanitizeNameInput, validateFullName } from "@/lib/auth-validation";

export default function ProductReviews({
  productId,
  productSlug = "",
  initialReviews,
  user,
  eligibility = { canReview: false, status: "login_required", message: "" },
}) {
  const router = useRouter();
  const [reviews, setReviews] = useState(initialReviews);
  const [status, setStatus] = useState(eligibility.status || "login_required");
  const [canReview, setCanReview] = useState(Boolean(eligibility.canReview));
  const [rating, setRating] = useState(5);
  const [name, setName] = useState(user?.name || "");
  const [city, setCity] = useState(user?.city || "");
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (saving || !canReview) return;
    setError("");
    setDone(false);
    const nameCheck = validateFullName(name);
    if (!nameCheck.ok) return setError(nameCheck.error);
    setSaving(true);
    const { ok, data, error: reqErr } = await fetchJson(`/api/products/${productId}/reviews`, {
      method: "POST",
      body: JSON.stringify({ name: nameCheck.value, city, rating, comment }),
    });
    setSaving(false);
    if (!ok) return setError(reqErr || "Could not post review.");
    setReviews((prev) => [{ ...data.review, verifiedPurchase: true }, ...prev]);
    setComment("");
    setRating(5);
    setDone(true);
    setCanReview(false);
    setStatus("already_reviewed");
    router.refresh();
  }

  const loginNext = productSlug ? `/product/${encodeURIComponent(productSlug)}#reviews` : "/account";

  return (
    <section className="section" id="reviews">
      <div className="section-head">
        <div>
          <span className="eyebrow">100% Verified Buyer Reviews</span>
          <h2>Reviews ({reviews.length})</h2>
        </div>
      </div>

      <div className="reviews-layout">
        <div className="review-list">
          {reviews.length === 0 ? (
            <div className="empty">
              <h3>No verified reviews yet</h3>
              <p className="muted">Reviews appear here once verified buyers share how this piece looks in their space.</p>
            </div>
          ) : (
            reviews.map((r) => (
              <article className="review-card" key={r.id}>
                <div className="review-head">
                  <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", flexWrap: "wrap" }}>
                    <strong>{r.name}</strong>
                    {r.city && <span className="muted">· {r.city}</span>}
                    {r.verifiedPurchase !== false && (
                      <span className="badge badge-PAID" style={{ fontSize: "0.7rem", padding: "0.14rem 0.5rem" }}>
                        ✓ Verified Purchase
                      </span>
                    )}
                  </div>
                  <span className="stars" aria-label={`${r.rating} out of 5 stars`}>
                    {"★".repeat(r.rating)}
                    {"☆".repeat(5 - r.rating)}
                  </span>
                </div>
                <p style={{ margin: "0.6rem 0 0.4rem" }}>{r.comment}</p>
                <span className="muted" style={{ fontSize: "0.78rem" }}>
                  {new Date(r.createdAt).toLocaleDateString("en-PK", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              </article>
            ))
          )}
        </div>

        {canReview ? (
          <form className="panel" onSubmit={submit} style={{ display: "grid", gap: "0.9rem" }}>
            <div>
              <span className="badge badge-PAID" style={{ marginBottom: "0.35rem" }}>✓ Verified Buyer</span>
              <h3 style={{ margin: "0.2rem 0 0", fontSize: "1.2rem" }}>Write a verified review</h3>
            </div>
            <div className="field">
              <label>Your rating</label>
              <div className="star-picker" role="radiogroup" aria-label="Rating">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`star-btn ${n <= rating ? "on" : ""}`}
                    onClick={() => setRating(n)}
                    aria-label={`${n} stars`}
                  >
                    ★
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <label htmlFor="rev-name">Display name *</label>
              <input
                id="rev-name"
                className="input"
                required
                minLength={3}
                maxLength={50}
                placeholder="Letters & spaces only"
                value={name}
                onChange={(e) => setName(sanitizeNameInput(e.target.value))}
              />
            </div>
            <div className="field">
              <label htmlFor="rev-city">City (optional)</label>
              <input id="rev-city" className="input" maxLength={80} placeholder="e.g. DHA, Lahore" value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="rev-comment">Your review *</label>
              <textarea
                id="rev-comment"
                className="textarea"
                required
                minLength={6}
                maxLength={1200}
                placeholder="How is the metal finish, packaging, and delivery?"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
            </div>
            {error && <div className="alert alert-error">{error}</div>}
            <button type="submit" className="btn btn-brass btn-block" disabled={saving}>
              {saving ? "Posting…" : "Submit verified review"}
            </button>
          </form>
        ) : (
          <div className="panel" style={{ display: "grid", gap: "0.75rem", alignContent: "start" }}>
            {done && <div className="alert alert-success">Shukriya! Your verified review has been published.</div>}
            {status === "already_reviewed" ? (
              <>
                <span className="badge badge-PAID" style={{ width: "fit-content" }}>✓ Verified Review Posted</span>
                <h3 style={{ margin: 0, fontSize: "1.15rem" }}>Thank you for your feedback</h3>
                <p className="muted" style={{ margin: 0, fontSize: "0.9rem" }}>
                  Each verified buyer can submit one review per product to keep ratings honest and transparent.
                </p>
              </>
            ) : status === "order_pending" ? (
              <>
                <span className="badge badge-PENDING" style={{ width: "fit-content" }}>Order Pending</span>
                <h3 style={{ margin: 0, fontSize: "1.15rem" }}>Review unlocks after confirmation</h3>
                <p className="muted" style={{ margin: 0, fontSize: "0.9rem" }}>
                  We see your order for this piece! You will be able to post a verified review as soon as your order is confirmed or delivered.
                </p>
                <Link href="/account" className="btn btn-ghost btn-sm" style={{ width: "fit-content" }}>
                  View my orders
                </Link>
              </>
            ) : status === "not_purchased" ? (
              <>
                <span className="eyebrow">Verified Buyers Only</span>
                <h3 style={{ margin: 0, fontSize: "1.15rem" }}>Verified purchase required</h3>
                <p className="muted" style={{ margin: 0, fontSize: "0.9rem" }}>
                  To protect authenticity and transparency, only customers who purchased this specific product from their account can leave a review.
                </p>
                <Link href="/contact" className="btn btn-ghost btn-sm" style={{ width: "fit-content" }}>
                  Ask a question about this piece
                </Link>
              </>
            ) : (
              <>
                <span className="eyebrow">Verified Buyers Only</span>
                <h3 style={{ margin: 0, fontSize: "1.15rem" }}>Purchased this piece?</h3>
                <p className="muted" style={{ margin: 0, fontSize: "0.9rem" }}>
                  To keep Metal Canvas reviews 100% genuine and free from spam, only logged-in customers who purchased this product can write a review.
                </p>
                <Link href={`/login?next=${encodeURIComponent(loginNext)}`} className="btn btn-brass btn-sm" style={{ width: "fit-content" }}>
                  Log in to write a review
                </Link>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

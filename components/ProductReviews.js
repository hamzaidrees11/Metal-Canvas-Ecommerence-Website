"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function ProductReviews({ productId, initialReviews, user }) {
  const router = useRouter();
  const [reviews, setReviews] = useState(initialReviews);
  const [rating, setRating] = useState(5);
  const [name, setName] = useState(user?.name || "");
  const [city, setCity] = useState(user?.city || "");
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setDone(false);
    setSaving(true);
    const res = await fetch(`/api/products/${productId}/reviews`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, city, rating, comment }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) return setError(data.error || "Could not post review.");
    setReviews((prev) => [data.review, ...prev]);
    setComment("");
    setRating(5);
    setDone(true);
    router.refresh();
  }

  return (
    <section className="section" id="reviews">
      <div className="section-head">
        <div>
          <span className="eyebrow">Customer reviews</span>
          <h2>Reviews ({reviews.length})</h2>
        </div>
      </div>

      <div className="reviews-layout">
        <div className="review-list">
          {reviews.length === 0 ? (
            <div className="empty">
              <h3>No reviews yet</h3>
              <p className="muted">Be the first to share how this piece looks on your wall.</p>
            </div>
          ) : (
            reviews.map((r) => (
              <article className="review-card" key={r.id}>
                <div className="review-head">
                  <div>
                    <strong>{r.name}</strong>
                    {r.city && <span className="muted"> · {r.city}</span>}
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

        <form className="panel" onSubmit={submit} style={{ display: "grid", gap: "0.9rem" }}>
          <h3 style={{ margin: 0, fontSize: "1.2rem" }}>Write a review</h3>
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
            <label htmlFor="rev-name">Your name *</label>
            <input id="rev-name" className="input" required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="rev-city">City (optional)</label>
            <input id="rev-city" className="input" placeholder="e.g. DHA, Lahore" value={city} onChange={(e) => setCity(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="rev-comment">Your review *</label>
            <textarea
              id="rev-comment"
              className="textarea"
              required
              minLength={6}
              placeholder="How is the metal finish, packaging, and delivery?"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </div>
          {error && <div className="alert alert-error">{error}</div>}
          {done && <div className="alert alert-success">Shukriya! Your review has been published.</div>}
          <button type="submit" className="btn btn-brass btn-block" disabled={saving}>
            {saving ? "Posting…" : "Submit review"}
          </button>
        </form>
      </div>
    </section>
  );
}

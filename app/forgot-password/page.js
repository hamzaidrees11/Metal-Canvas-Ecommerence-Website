"use client";

import { useState } from "react";
import Link from "next/link";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setResult(null);
    setLoading(true);
    const res = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) return setError(data.error || "Could not send reset link.");
    setResult(data);
  }

  return (
    <div className="container" style={{ maxWidth: 480, padding: "4rem 1rem" }}>
      <form className="panel" onSubmit={submit} style={{ display: "grid", gap: "1rem" }}>
        <div>
          <span className="eyebrow">Account recovery</span>
          <h1 style={{ fontSize: "1.9rem", marginTop: "0.4rem" }}>Reset your password</h1>
          <p className="muted" style={{ fontSize: "0.92rem" }}>
            Enter your account email and we&apos;ll send you a link to choose a new password.
          </p>
        </div>

        <div className="field">
          <label htmlFor="fp-email">Email address</label>
          <input
            id="fp-email"
            type="email"
            className="input"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {result && (
          <div className="alert alert-success">
            {result.message}
            {result.devResetUrl && (
              <div style={{ marginTop: "0.5rem" }}>
                <small>
                  Dev preview (SMTP not configured):{" "}
                  <Link href={result.devResetUrl.replace(/^https?:\/\/[^/]+/, "")} className="link">
                    Open reset link →
                  </Link>
                </small>
              </div>
            )}
          </div>
        )}

        <button type="submit" className="btn btn-brass btn-block" disabled={loading}>
          {loading ? "Sending…" : "Send reset link"}
        </button>

        <Link href="/login" className="link" style={{ textAlign: "center", fontSize: "0.9rem" }}>
          ← Back to login
        </Link>
      </form>
    </div>
  );
}

"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

function ResetFormInner() {
  const sp = useSearchParams();
  const token = sp.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (password.length < 6) return setError("Password must be at least 6 characters.");
    if (password !== confirm) return setError("Passwords do not match.");

    setLoading(true);
    const res = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) return setError(data.error || "Could not reset password.");
    setDone(true);
  }

  if (!token) {
    return (
      <div className="empty">
        <h3>Invalid reset link</h3>
        <p className="muted">This password reset link is missing a token.</p>
        <Link href="/forgot-password" className="btn btn-sm">
          Request a new link
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="panel" style={{ textAlign: "center", display: "grid", gap: "1rem" }}>
        <h2>Password updated!</h2>
        <p className="muted">You can now log in with your new password.</p>
        <Link href="/login" className="btn btn-brass">
          Log in now
        </Link>
      </div>
    );
  }

  return (
    <form className="panel" onSubmit={submit} style={{ display: "grid", gap: "1rem" }}>
      <div>
        <span className="eyebrow">New password</span>
        <h1 style={{ fontSize: "1.9rem", marginTop: "0.4rem" }}>Choose a new password</h1>
      </div>
      <div className="field">
        <label htmlFor="rp-pass">New password (min 6 characters)</label>
        <input
          id="rp-pass"
          type="password"
          className="input"
          required
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor="rp-confirm">Confirm new password</label>
        <input
          id="rp-confirm"
          type="password"
          className="input"
          required
          minLength={6}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      <button type="submit" className="btn btn-brass btn-block" disabled={loading}>
        {loading ? "Updating…" : "Set new password"}
      </button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="container" style={{ maxWidth: 480, padding: "4rem 1rem" }}>
      <Suspense fallback={<div style={{ minHeight: "30vh" }} />}>
        <ResetFormInner />
      </Suspense>
    </div>
  );
}

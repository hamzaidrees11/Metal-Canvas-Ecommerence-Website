"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function AuthForm({ mode, next = "/account" }) {
  const isRegister = mode === "register";
  const router = useRouter();
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const res = await fetch(isRegister ? "/api/auth/register" : "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    let data = {};
    try {
      data = await res.json();
    } catch {}
    if (!res.ok) {
      setLoading(false);
      return setError(data.error || `Request failed (HTTP ${res.status}). Please try again.`);
    }
    const target = !isRegister && data.user?.role === "ADMIN" && next === "/account" ? "/admin" : next;
    router.push(target);
    router.refresh();
  }

  return (
    <form className="auth-card" onSubmit={submit}>
      <div>
        <span className="eyebrow">{isRegister ? "New customer" : "Welcome back"}</span>
        <h1 style={{ marginTop: "0.4rem" }}>{isRegister ? "Create an account" : "Log in"}</h1>
      </div>

      {isRegister && (
        <div className="field">
          <label htmlFor="auth-name">Full name</label>
          <input id="auth-name" className="input" required value={form.name} onChange={set("name")} autoComplete="name" />
        </div>
      )}

      <div className="field">
        <label htmlFor="auth-email">Email</label>
        <input
          id="auth-email"
          className="input"
          type="email"
          required
          value={form.email}
          onChange={set("email")}
          autoComplete="email"
        />
      </div>

      {isRegister && (
        <div className="field">
          <label htmlFor="auth-phone">Mobile number (optional)</label>
          <input
            id="auth-phone"
            className="input"
            inputMode="tel"
            placeholder="03XX XXXXXXX"
            value={form.phone}
            onChange={set("phone")}
            autoComplete="tel"
          />
        </div>
      )}

      <div className="field">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <label htmlFor="auth-password">Password</label>
          {!isRegister && (
            <Link href="/forgot-password" className="link" style={{ fontSize: "0.84rem" }}>
              Forgot password?
            </Link>
          )}
        </div>
        <input
          id="auth-password"
          className="input"
          type="password"
          required
          minLength={6}
          value={form.password}
          onChange={set("password")}
          autoComplete={isRegister ? "new-password" : "current-password"}
        />
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <button type="submit" className="btn btn-brass btn-block" disabled={loading} id="auth-submit">
        {loading ? "Please wait…" : isRegister ? "Create account" : "Log in"}
      </button>

      <p className="muted" style={{ fontSize: "0.92rem" }}>
        {isRegister ? (
          <>
            Already have an account?{" "}
            <Link href="/login" className="link">
              Log in
            </Link>
          </>
        ) : (
          <>
            New to Metal Canvas?{" "}
            <Link href="/register" className="link">
              Create an account
            </Link>
          </>
        )}
      </p>
    </form>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { fetchJson } from "@/lib/fetch-safe";

export default function AuthForm({
  mode,
  next = "/",
  initialEmail = "",
  justVerified = false,
  customEyebrow = "",
  customHeading = "",
}) {
  const isRegister = mode === "register";
  const router = useRouter();
  const [form, setForm] = useState({ name: "", email: initialEmail || "", phone: "", password: "" });
  const [step, setStep] = useState("details"); // "details" | "verify" (register only)
  const [pendingEmail, setPendingEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const [info, setInfo] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submitDetails(e) {
    e.preventDefault();
    if (loading) return;
    setError("");
    setInfo("");
    setLoading(true);

    const { ok, data, error: reqErr } = await fetchJson(isRegister ? "/api/auth/register" : "/api/auth/login", {
      method: "POST",
      body: JSON.stringify(form),
    });

    if (!ok) {
      setLoading(false);
      return setError(reqErr || "Request failed. Please try again.");
    }

    if (isRegister) {
      setLoading(false);
      setPendingEmail(data.email || form.email.trim().toLowerCase());
      setOtpCode("");
      setCooldown(Number(data.cooldownSeconds || 45));
      setInfo(data.message || "We sent a 6-digit verification code to your email.");
      setStep("verify");
      return;
    }

    const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
    const target = data.user?.role === "ADMIN" && safeNext === "/" ? "/admin" : safeNext;
    router.push(target);
    router.refresh();
  }

  async function submitVerify(e) {
    e.preventDefault();
    if (loading) return;
    const cleanCode = otpCode.replace(/\D/g, "");
    if (cleanCode.length !== 6) {
      return setError("Please enter the 6-digit verification code sent to your email.");
    }

    setError("");
    setInfo("");
    setLoading(true);

    const { ok, data, error: reqErr } = await fetchJson("/api/auth/register/verify", {
      method: "POST",
      body: JSON.stringify({ email: pendingEmail, code: cleanCode }),
    });

    if (!ok) {
      setLoading(false);
      return setError(reqErr || "Invalid verification code. Please try again.");
    }

    const verifiedEmail = data.email || pendingEmail;
    const loginParams = new URLSearchParams({ verified: "1", email: verifiedEmail });
    if (next && next.startsWith("/") && !next.startsWith("//") && next !== "/") {
      loginParams.set("next", next);
    }
    router.push(`/login?${loginParams.toString()}`);
    router.refresh();
  }

  async function handleResend() {
    if (resending || cooldown > 0 || !pendingEmail) return;
    setError("");
    setInfo("");
    setResending(true);

    const { ok, data, error: reqErr } = await fetchJson("/api/auth/register/resend", {
      method: "POST",
      body: JSON.stringify({ email: pendingEmail }),
    });

    setResending(false);
    if (!ok) {
      return setError(reqErr || "Could not resend code. Please try again.");
    }
    setOtpCode("");
    setCooldown(Number(data.cooldownSeconds || 45));
    setInfo(data.message || `A new verification code was sent to ${pendingEmail}.`);
  }

  if (isRegister && step === "verify") {
    return (
      <form className="auth-card" onSubmit={submitVerify}>
        <div>
          <span className="eyebrow">Step 2 of 2 · Email Verification</span>
          <h1 style={{ marginTop: "0.4rem" }}>Verify your email</h1>
          <p className="muted" style={{ fontSize: "0.92rem", marginTop: "0.35rem" }}>
            We sent a 6-digit verification code to <strong>{pendingEmail}</strong>. Enter it below to activate your account (check Spam/Promotions if not in Inbox).
          </p>
        </div>

        {info && (
          <div className="alert alert-success" role="status">
            {info}
          </div>
        )}

        <div className="field">
          <label htmlFor="auth-otp">6-digit verification code</label>
          <input
            id="auth-otp"
            className="input otp-input"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="000000"
            maxLength={6}
            required
            autoFocus
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          />
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        <button
          type="submit"
          className="btn btn-brass btn-block"
          disabled={loading || otpCode.length !== 6}
          id="auth-verify-submit"
        >
          {loading ? "Verifying…" : "Verify & Create Account"}
        </button>

        <div className="otp-meta-row">
          <button
            type="button"
            className="text-btn"
            id="auth-resend-otp"
            disabled={resending || cooldown > 0}
            onClick={handleResend}
          >
            {resending
              ? "Sending…"
              : cooldown > 0
              ? `Resend code in ${cooldown}s`
              : "Resend verification code"}
          </button>
          <button
            type="button"
            className="text-btn"
            onClick={() => {
              setStep("details");
              setError("");
              setInfo("");
            }}
          >
            Change email
          </button>
        </div>
      </form>
    );
  }

  return (
    <form className="auth-card" onSubmit={submitDetails}>
      <div>
        <span className="eyebrow">
          {customEyebrow || (isRegister ? "Step 1 of 2 · New customer" : "Welcome back")}
        </span>
        <h1 style={{ marginTop: "0.4rem" }}>
          {customHeading || (isRegister ? "Create an account" : "Log in")}
        </h1>
      </div>

      {!isRegister && justVerified && (
        <div className="alert alert-success" role="status" id="login-verified-banner">
          ✓ Email verified! Your account has been created — please log in with your email and password.
        </div>
      )}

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
        {loading ? "Please wait…" : isRegister ? "Send verification code" : "Log in"}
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

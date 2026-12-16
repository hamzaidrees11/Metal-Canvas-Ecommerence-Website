"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { fetchJson } from "@/lib/fetch-safe";
import {
  sanitizeNameInput,
  sanitizePhoneInput,
  validateEmail,
  validateFullName,
  validatePakPhone,
  validatePassword,
  validateRegistrationInput,
} from "@/lib/auth-validation";

export default function AuthForm({
  mode,
  next = "/",
  initialEmail = "",
  justVerified = false,
  checkoutRequired = false,
  customDesignRequired = false,
  customEyebrow = "",
  customHeading = "",
}) {
  const isRegister = mode === "register";
  const isVerifyPage = mode === "verify";
  const router = useRouter();
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  const isCheckoutFlow = Boolean(
    checkoutRequired || safeNext === "/checkout" || safeNext.startsWith("/checkout?")
  );
  const isCustomDesignFlow = Boolean(
    customDesignRequired || safeNext === "/custom-design" || safeNext.startsWith("/custom-design?")
  );
  const nextQuery = safeNext !== "/" ? `?next=${encodeURIComponent(safeNext)}` : "";
  const registerHref = `/register${nextQuery}`;
  const loginHref = `/login${nextQuery}`;

  const [form, setForm] = useState({
    name: "",
    email: isVerifyPage ? initialEmail || "" : "",
    phone: "",
    password: "",
    confirmPassword: "",
  });
  const [touched, setTouched] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [step, setStep] = useState(isVerifyPage ? "verify" : "details"); // "details" | "verify" | "verified"
  const [pendingEmail, setPendingEmail] = useState(isVerifyPage ? initialEmail || "" : "");
  const [otpCode, setOtpCode] = useState("");
  const [cooldown, setCooldown] = useState(isVerifyPage ? 45 : 0);
  const [resending, setResending] = useState(false);
  const [info, setInfo] = useState(
    isVerifyPage && initialEmail ? `We sent a 6-digit verification code to ${initialEmail}.` : ""
  );
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    if (step !== "verified") return;
    const loginParams = new URLSearchParams({ verified: "1" });
    if (next && next.startsWith("/") && !next.startsWith("//") && next !== "/") {
      loginParams.set("next", next);
    }
    const targetUrl = `/login?${loginParams.toString()}`;
    const timer = window.setTimeout(() => {
      router.push(targetUrl);
      router.refresh();
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [step, next, router]);

  const set = (k) => (e) => {
    let val = e.target.value;
    if (k === "name") val = sanitizeNameInput(val);
    if (k === "phone") val = sanitizePhoneInput(val);
    setForm((f) => ({ ...f, [k]: val }));
    setFieldErrors((fe) => (fe[k] ? { ...fe, [k]: "" } : fe));
    if (error) setError("");
  };

  const markTouched = (k) => () => setTouched((t) => ({ ...t, [k]: true }));

  // Live per-field checks for registration UI
  const liveName = isRegister ? validateFullName(form.name) : { ok: true, error: "" };
  const liveEmail = validateEmail(form.email);
  const livePhone = isRegister ? validatePakPhone(form.phone, { required: false }) : { ok: true, error: "" };
  const livePassword = isRegister
    ? validatePassword(form.password, { name: form.name, email: form.email, phone: form.phone })
    : { ok: true, error: "", checks: {} };
  const liveConfirmErr =
    isRegister && (touched.confirmPassword || form.confirmPassword.length > 0) && form.confirmPassword !== form.password
      ? "Passwords do not match."
      : "";

  const nameError = fieldErrors.name || (isRegister && touched.name && !liveName.ok ? liveName.error : "");
  const emailError = fieldErrors.email || (touched.email && form.email.trim() && !liveEmail.ok ? liveEmail.error : "");
  const phoneError =
    fieldErrors.phone || (isRegister && (touched.phone || form.phone.trim()) && !livePhone.ok ? livePhone.error : "");
  const passwordError =
    fieldErrors.password || (isRegister && touched.password && !livePassword.ok ? livePassword.error : "");
  const confirmError = fieldErrors.confirmPassword || liveConfirmErr;

  async function submitDetails(e) {
    e.preventDefault();
    if (loading) return;
    setError("");
    setInfo("");

    if (isRegister) {
      setTouched({ name: true, email: true, phone: true, password: true, confirmPassword: true });
      const check = validateRegistrationInput(form, { requireConfirm: true });
      if (!check.ok) {
        setFieldErrors(check.fieldErrors);
        return setError(check.error);
      }
      setFieldErrors({});
      setLoading(true);

      const { ok, data, error: reqErr } = await fetchJson("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: check.clean.name,
          email: check.clean.email,
          phone: check.clean.phone,
          password: check.clean.password,
        }),
      });

      setLoading(false);
      if (!ok) {
        if (data?.fieldErrors) setFieldErrors(data.fieldErrors);
        return setError(reqErr || "Could not create account. Please review your details.");
      }

      const targetEmail = data.email || check.clean.email;
      const verifyParams = new URLSearchParams({ email: targetEmail });
      if (next && next.startsWith("/") && !next.startsWith("//") && next !== "/") {
        verifyParams.set("next", next);
      }
      // Move cleanly to the dedicated OTP verification page (next window/screen)
      router.push(`/register/verify?${verifyParams.toString()}`);
      return;
    }

    // Login mode
    setTouched({ email: true, password: true });
    if (!liveEmail.ok) {
      setFieldErrors({ email: liveEmail.error });
      return setError(liveEmail.error);
    }
    if (!form.password) {
      setFieldErrors({ password: "Password is required." });
      return setError("Please enter your password.");
    }

    setLoading(true);
    const { ok, data, error: reqErr } = await fetchJson("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: liveEmail.value, password: form.password }),
    });

    if (!ok) {
      setLoading(false);
      return setError(reqErr || "Incorrect email or password.");
    }

    const target = data.user?.role === "ADMIN" && safeNext === "/" ? "/admin" : safeNext;
    router.push(target);
    router.refresh();
  }

  async function submitVerify(e) {
    e.preventDefault();
    if (loading) return;
    const targetEmail = (pendingEmail || form.email).trim().toLowerCase();
    const emailCheck = validateEmail(targetEmail);
    if (!emailCheck.ok) {
      return setError(emailCheck.error);
    }
    const cleanCode = otpCode.replace(/\D/g, "");
    if (cleanCode.length !== 6) {
      return setError("Please enter the 6-digit verification code sent to your email.");
    }

    setError("");
    setInfo("");
    setLoading(true);

    const { ok, error: reqErr } = await fetchJson("/api/auth/register/verify", {
      method: "POST",
      body: JSON.stringify({ email: emailCheck.value, code: cleanCode }),
    });

    setLoading(false);
    if (!ok) {
      return setError(reqErr || "Invalid verification code. Please try again.");
    }

    setPendingEmail(emailCheck.value);
    setStep("verified");
  }

  async function handleResend() {
    const targetEmail = (pendingEmail || form.email).trim().toLowerCase();
    if (resending || cooldown > 0 || !targetEmail) return;
    setError("");
    setInfo("");
    setResending(true);

    const { ok, data, error: reqErr } = await fetchJson("/api/auth/register/resend", {
      method: "POST",
      body: JSON.stringify({ email: targetEmail }),
    });

    setResending(false);
    if (!ok) {
      return setError(reqErr || "Could not resend code. Please try again.");
    }
    setOtpCode("");
    setCooldown(Number(data.cooldownSeconds || 45));
    setInfo(data.message || `A new verification code was sent to ${targetEmail}.`);
  }

  // Step 3: Explicit Successful Verification confirmation screen before manual Login
  if (step === "verified") {
    const loginParams = new URLSearchParams({ verified: "1" });
    if (next && next.startsWith("/") && !next.startsWith("//") && next !== "/") {
      loginParams.set("next", next);
    }
    return (
      <div className="auth-card" id="otp-verified-success" role="status">
        <div>
          <span className="eyebrow" style={{ color: "var(--success)" }}>
            Verification Successful
          </span>
          <h1 style={{ marginTop: "0.4rem" }}>Email verified!</h1>
          <p className="muted" style={{ fontSize: "0.94rem", marginTop: "0.4rem" }}>
            Your account has been verified and created successfully. Redirecting you to the <strong>Login</strong> page
            so you can sign in with your email and password…
          </p>
        </div>

        <div className="alert alert-success">
          ✓ Verification successful! Please log in manually with your registered email and password.
        </div>

        <Link href={`/login?${loginParams.toString()}`} className="btn btn-brass btn-block" id="go-to-login-btn">
          Continue to Login →
        </Link>
      </div>
    );
  }

  // Step 2: Dedicated Email OTP Verification screen
  if (step === "verify") {
    const displayEmail = pendingEmail || form.email;
    return (
      <form className="auth-card" onSubmit={submitVerify} noValidate>
        <div>
          <span className="eyebrow">Step 2 of 2 · Email OTP Verification</span>
          <h1 style={{ marginTop: "0.4rem" }}>Enter verification code</h1>
          <p className="muted" style={{ fontSize: "0.92rem", marginTop: "0.35rem" }}>
            {displayEmail ? (
              <>
                We sent a 6-digit OTP code to <strong>{displayEmail}</strong>. Enter it below to verify your email
                (check Spam/Promotions if not in Inbox).
              </>
            ) : (
              <>Enter your registered email and the 6-digit OTP sent to your inbox.</>
            )}
          </p>
        </div>

        {info && (
          <div className="alert alert-success" role="status">
            {info}
          </div>
        )}

        {!pendingEmail && (
          <div className="field">
            <label htmlFor="auth-verify-email">Registered Email *</label>
            <input
              id="auth-verify-email"
              className="input"
              type="email"
              required
              placeholder="name@gmail.com"
              value={form.email}
              onChange={set("email")}
            />
          </div>
        )}

        <div className="field">
          <label htmlFor="auth-otp">6-digit OTP code *</label>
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
            onChange={(e) => {
              setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6));
              if (error) setError("");
            }}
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
          {loading ? "Verifying OTP…" : "Verify & Create Account"}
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
              ? `Resend OTP in ${cooldown}s`
              : "Resend OTP code"}
          </button>
          <Link href={registerHref} className="text-btn">
            Change email / details
          </Link>
        </div>
      </form>
    );
  }

  // Step 1: Registration or Login form
  return (
    <form className="auth-card" onSubmit={submitDetails} noValidate>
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
          ✓ Verification successful! Your account has been created — please enter your email and password below to log in
          {isCheckoutFlow
            ? " and complete your checkout."
            : isCustomDesignFlow
            ? " and submit your custom design."
            : "."}
        </div>
      )}

      {!isRegister && isCheckoutFlow && !justVerified && (
        <div className="demo-box" id="checkout-login-notice" role="status" style={{ display: "grid", gap: "0.55rem" }}>
          <div>
            <strong>Login required to checkout</strong>
            <p className="muted" style={{ margin: "0.2rem 0 0", fontSize: "0.88rem" }}>
              Please log in to complete your order — your cart items are safely saved.
            </p>
          </div>
          <Link
            href={registerHref}
            className="btn btn-ghost btn-sm"
            id="checkout-create-account-cta"
            style={{ justifySelf: "start" }}
          >
            New customer? Create a new account →
          </Link>
        </div>
      )}

      {!isRegister && isCustomDesignFlow && !justVerified && (
        <div className="demo-box" id="custom-design-login-notice" role="status" style={{ display: "grid", gap: "0.55rem" }}>
          <div>
            <strong>Login required for Custom Design</strong>
            <p className="muted" style={{ margin: "0.2rem 0 0", fontSize: "0.88rem" }}>
              Please log in or create a free account first to submit a custom design request, receive your official workshop receipt, and track live stages.
            </p>
          </div>
          <Link
            href={registerHref}
            className="btn btn-ghost btn-sm"
            id="custom-design-create-account-cta"
            style={{ justifySelf: "start" }}
          >
            New customer? Create a new account →
          </Link>
        </div>
      )}

      {isRegister && isCheckoutFlow && (
        <div className="demo-box" id="register-checkout-notice" role="status" style={{ fontSize: "0.88rem" }}>
          <strong>Step 1 of Checkout:</strong> Create your account &amp; verify your email OTP — your cart items will stay saved for checkout.
        </div>
      )}

      {isRegister && isCustomDesignFlow && (
        <div className="demo-box" id="register-custom-design-notice" role="status" style={{ fontSize: "0.88rem" }}>
          <strong>Step 1 of Custom Design:</strong> Create your account &amp; verify your email OTP — after logging in you&apos;ll be taken straight to the Custom Design Studio.
        </div>
      )}

      {isRegister && (
        <div className="field">
          <label htmlFor="auth-name">Full name *</label>
          <input
            id="auth-name"
            className="input"
            type="text"
            required
            minLength={3}
            maxLength={50}
            placeholder="Letters only, e.g. Muhammad Ali"
            value={form.name}
            onChange={set("name")}
            onBlur={markTouched("name")}
            autoComplete="name"
            aria-invalid={Boolean(nameError)}
          />
          {nameError ? (
            <span className="hint" role="alert" style={{ color: "var(--danger)" }}>
              {nameError}
            </span>
          ) : (
            <span className="hint">Letters &amp; spaces only (3–50 characters, no numbers or special characters).</span>
          )}
        </div>
      )}

      <div className="field">
        <label htmlFor="auth-email">Email *</label>
        <input
          id="auth-email"
          className="input"
          type="email"
          required
          maxLength={254}
          placeholder="e.g. name@gmail.com"
          value={form.email}
          onChange={set("email")}
          onBlur={markTouched("email")}
          autoComplete="email"
          aria-invalid={Boolean(emailError)}
        />
        {emailError && (
          <span className="hint" role="alert" style={{ color: "var(--danger)" }}>
            {emailError}
          </span>
        )}
      </div>

      {isRegister && (
        <div className="field">
          <label htmlFor="auth-phone">Mobile number (optional)</label>
          <input
            id="auth-phone"
            className="input"
            inputMode="tel"
            maxLength={15}
            placeholder="03XX XXXXXXX"
            value={form.phone}
            onChange={set("phone")}
            onBlur={markTouched("phone")}
            autoComplete="tel"
            aria-invalid={Boolean(phoneError)}
          />
          {phoneError && (
            <span className="hint" role="alert" style={{ color: "var(--danger)" }}>
              {phoneError}
            </span>
          )}
        </div>
      )}

      <div className="field">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <label htmlFor="auth-password">Password *</label>
          <div style={{ display: "flex", gap: "0.75rem", alignItems: "baseline" }}>
            <button
              type="button"
              className="text-btn"
              style={{ fontSize: "0.8rem" }}
              onClick={() => setShowPassword((s) => !s)}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
            {!isRegister && (
              <Link href="/forgot-password" className="link" style={{ fontSize: "0.84rem" }}>
                Forgot password?
              </Link>
            )}
          </div>
        </div>
        <input
          id="auth-password"
          className="input"
          type={showPassword ? "text" : "password"}
          required
          minLength={isRegister ? 8 : 1}
          maxLength={128}
          placeholder={isRegister ? "Min 8 chars, A-Z, a-z, 0-9 & symbol" : "Enter your password"}
          value={form.password}
          onChange={set("password")}
          onBlur={markTouched("password")}
          autoComplete={isRegister ? "new-password" : "current-password"}
          aria-invalid={Boolean(passwordError)}
        />
        {passwordError && (
          <span className="hint" role="alert" style={{ color: "var(--danger)" }}>
            {passwordError}
          </span>
        )}
        {isRegister && (
          <ul className="pw-rules-grid" id="auth-password-rules" aria-label="Password requirements">
            <li className={`pw-rule ${livePassword.checks.minLength && livePassword.checks.noSpaces ? "ok" : ""}`}>
              {livePassword.checks.minLength && livePassword.checks.noSpaces ? "✓" : "•"} 8+ chars (no spaces)
            </li>
            <li className={`pw-rule ${livePassword.checks.hasUpper ? "ok" : ""}`}>
              {livePassword.checks.hasUpper ? "✓" : "•"} 1 uppercase (A–Z)
            </li>
            <li className={`pw-rule ${livePassword.checks.hasLower ? "ok" : ""}`}>
              {livePassword.checks.hasLower ? "✓" : "•"} 1 lowercase (a–z)
            </li>
            <li className={`pw-rule ${livePassword.checks.hasNumber ? "ok" : ""}`}>
              {livePassword.checks.hasNumber ? "✓" : "•"} 1 number (0–9)
            </li>
            <li className={`pw-rule ${livePassword.checks.hasSpecial ? "ok" : ""}`}>
              {livePassword.checks.hasSpecial ? "✓" : "•"} 1 special (!@#$%)
            </li>
            <li className={`pw-rule ${form.password && livePassword.checks.notName && livePassword.checks.notEmail ? "ok" : ""}`}>
              {form.password && livePassword.checks.notName && livePassword.checks.notEmail ? "✓" : "•"} Not name or email
            </li>
          </ul>
        )}
      </div>

      {isRegister && (
        <div className="field">
          <label htmlFor="auth-confirm-password">Confirm password *</label>
          <input
            id="auth-confirm-password"
            className="input"
            type={showPassword ? "text" : "password"}
            required
            maxLength={128}
            placeholder="Re-enter your password"
            value={form.confirmPassword}
            onChange={set("confirmPassword")}
            onBlur={markTouched("confirmPassword")}
            autoComplete="new-password"
            aria-invalid={Boolean(confirmError)}
          />
          {confirmError && (
            <span className="hint" role="alert" style={{ color: "var(--danger)" }}>
              {confirmError}
            </span>
          )}
        </div>
      )}

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <button type="submit" className="btn btn-brass btn-block" disabled={loading} id="auth-submit">
        {loading ? "Please wait…" : isRegister ? "Send Verification OTP →" : "Log in"}
      </button>

      <p className="muted" style={{ fontSize: "0.92rem" }}>
        {isRegister ? (
          <>
            Already have an account?{" "}
            <Link href={loginHref} className="link">
              Log in
            </Link>
          </>
        ) : (
          <>
            New to Metal Canvas?{" "}
            <Link href={registerHref} className="link">
              Create a new account
            </Link>
          </>
        )}
      </p>
    </form>
  );
}

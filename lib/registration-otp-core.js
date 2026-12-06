// Pure, test-safe 6-digit email OTP verification logic for new customer registrations.
// Uses cryptographically secure randomInt, HMAC-SHA256 hashing, timingSafeEqual comparison,
// brute-force attempt caps, expiry enforcement, and per-email resend cooldowns.

import crypto from "node:crypto";

export const OTP_LENGTH = 6;
export const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const OTP_TTL_MINUTES = 10;
export const OTP_RESEND_COOLDOWN_MS = 45 * 1000; // 45 seconds
export const OTP_RESEND_COOLDOWN_SECONDS = 45;
export const OTP_MAX_ATTEMPTS = 5;

export function resolveOtpSecret(env = process.env) {
  const secret = String(env.AUTH_SECRET || "").trim();
  if (!secret && env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET environment variable must be set in production.");
  }
  return secret || "dev-only-otp-secret-change-me";
}

/** Generates a cryptographically secure 6-digit numeric OTP code (100000–999999). */
export function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

/** Strips whitespace/hyphens and validates that input is strictly 6 numeric digits. */
export function normalizeOtpCode(raw) {
  const digits = String(raw || "").replace(/[\s-]/g, "");
  return /^\d{6}$/.test(digits) ? digits : null;
}

/** Formats 6-digit code cleanly for display in emails ("123 456"). */
export function formatOtpDisplay(code) {
  const digits = normalizeOtpCode(code);
  return digits ? `${digits.slice(0, 3)} ${digits.slice(3)}` : String(code || "");
}

/** Computes a keyed HMAC-SHA256 digest binding the OTP code to the normalized email address. */
export function hashRegistrationOtp(email, code, secret) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanCode = String(code || "").trim();
  return crypto
    .createHmac("sha256", String(secret))
    .update(`mc-reg-otp:v1:${cleanEmail}:${cleanCode}`)
    .digest("hex");
}

/** Timing-safe verification of a candidate OTP code against the stored HMAC-SHA256 digest. */
export function verifyRegistrationOtpHash(email, code, expectedHash, secret) {
  if (!expectedHash || typeof expectedHash !== "string") return false;
  const candidate = hashRegistrationOtp(email, code, secret);
  const a = Buffer.from(candidate, "hex");
  const b = Buffer.from(expectedHash, "hex");
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Computes remaining resend cooldown in whole seconds (0 when resend is allowed). */
export function getResendCooldownSeconds(lastSentAt, now = new Date()) {
  if (!lastSentAt) return 0;
  const sentMs = new Date(lastSentAt).getTime();
  if (Number.isNaN(sentMs)) return 0;
  const elapsed = now.getTime() - sentMs;
  if (elapsed >= OTP_RESEND_COOLDOWN_MS) return 0;
  return Math.max(1, Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000));
}

/**
 * Pure state-machine evaluation for verifying a pending registration OTP code.
 * Never mutates the DB directly; returns structured action instructions for the route handler.
 */
export function evaluateOtpVerification(pending, rawCode, secret, now = new Date()) {
  const code = normalizeOtpCode(rawCode);
  if (!code) {
    return {
      ok: false,
      status: 400,
      error: "Please enter the 6-digit verification code sent to your email.",
      shouldInvalidate: false,
      incrementAttempt: false,
    };
  }

  if (!pending) {
    return {
      ok: false,
      status: 400,
      error: "No pending verification found for this email. Please register again to receive a fresh code.",
      shouldInvalidate: false,
      incrementAttempt: false,
    };
  }

  const expiresMs = new Date(pending.expiresAt).getTime();
  if (Number.isNaN(expiresMs) || now.getTime() > expiresMs) {
    return {
      ok: false,
      status: 410,
      error: "This verification code has expired. Please request a new code.",
      shouldInvalidate: true,
      incrementAttempt: false,
    };
  }

  const priorAttempts = Number(pending.attempts || 0);
  if (priorAttempts >= OTP_MAX_ATTEMPTS) {
    return {
      ok: false,
      status: 429,
      error: "Too many incorrect attempts. Please request a new verification code.",
      shouldInvalidate: true,
      incrementAttempt: false,
    };
  }

  const matched = verifyRegistrationOtpHash(pending.email, code, pending.codeHash, secret);
  if (!matched) {
    const nextAttempts = priorAttempts + 1;
    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts);
    if (remaining === 0) {
      return {
        ok: false,
        status: 429,
        error: "Too many incorrect attempts. Please request a new verification code.",
        shouldInvalidate: true,
        incrementAttempt: true,
      };
    }
    return {
      ok: false,
      status: 400,
      error: `Incorrect verification code. ${remaining} ${remaining === 1 ? "attempt" : "attempts"} remaining.`,
      shouldInvalidate: false,
      incrementAttempt: true,
      remainingAttempts: remaining,
    };
  }

  return { ok: true };
}

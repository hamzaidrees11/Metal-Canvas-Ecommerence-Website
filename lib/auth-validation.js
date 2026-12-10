// Shared Client + Server Account Integrity & Validation Engine.
// Pure JS (no DB/server-only imports) so registration UI, API routes, profile updates,
// password resets, and unit tests all enforce the exact same security rules.
import { isValidPakPhone } from "./store.js";

const COMMON_WEAK_PASSWORDS = new Set([
  "password1!",
  "password@1",
  "password@123",
  "p@ssword1",
  "p@ssw0rd",
  "qwerty@1",
  "qwerty@123",
  "admin@123",
  "welcome@1",
  "welcome@123",
  "abc@1234",
  "abcd@1234",
  "12345678a!",
  "a1234567!",
  "test@1234",
  "user@1234",
  "pakistan@1",
  "pakistan@123",
]);

/**
 * Validates a human full name:
 * - Required, 3–50 characters
 * - Letters (A–Z, a–z) and single spaces ONLY (no digits, no special characters)
 * - Max 5 words, each word max 20 letters, no 4+ repeated identical letters (e.g. "Aaaaa")
 */
export function validateFullName(raw) {
  const collapsed = String(raw || "")
    .trim()
    .replace(/\s+/g, " ");

  if (!collapsed) {
    return { ok: false, value: "", error: "Full name is required." };
  }
  if (/\d/.test(collapsed)) {
    return { ok: false, value: collapsed, error: "Full name cannot contain numbers." };
  }
  if (!/^[A-Za-z ]+$/.test(collapsed)) {
    return {
      ok: false,
      value: collapsed,
      error: "Full name can only contain letters and spaces (no special characters or numbers).",
    };
  }
  if (collapsed.length < 3) {
    return { ok: false, value: collapsed, error: "Full name must be at least 3 letters long." };
  }
  if (collapsed.length > 50) {
    return { ok: false, value: collapsed, error: "Full name is too long (maximum 50 characters)." };
  }

  const words = collapsed.split(" ");
  if (words.length > 5) {
    return { ok: false, value: collapsed, error: "Please enter a realistic full name (maximum 5 words)." };
  }
  if (words.some((w) => w.length > 20)) {
    return { ok: false, value: collapsed, error: "Please enter a valid human name (no overly long single word)." };
  }
  if (/([a-z])\1{3,}/i.test(collapsed.replace(/\s+/g, ""))) {
    return { ok: false, value: collapsed, error: "Please enter your real full name (avoid repeated letters)." };
  }

  return { ok: true, value: collapsed, error: "" };
}

/**
 * Strict RFC-safe email validation:
 * - Requires '@' and proper domain + TLD (e.g. name@gmail.com)
 * - Blocks spaces, consecutive dots, leading/trailing dots/hyphens, missing TLD, or numeric TLDs
 */
export function validateEmail(raw) {
  const clean = String(raw || "").trim().toLowerCase();
  if (!clean) {
    return { ok: false, value: "", error: "Email address is required." };
  }
  if (clean.length > 254) {
    return { ok: false, value: clean, error: "Email address is too long." };
  }
  if (/\s/.test(clean)) {
    return { ok: false, value: clean, error: "Email address cannot contain spaces." };
  }
  if (!clean.includes("@")) {
    return { ok: false, value: clean, error: "Email address must include '@' (e.g. name@gmail.com)." };
  }
  const parts = clean.split("@");
  if (parts.length !== 2) {
    return { ok: false, value: clean, error: "Email address can contain only one '@' symbol." };
  }
  const [local, domain] = parts;
  if (!local || local.length > 64 || local.startsWith(".") || local.endsWith(".") || local.includes("..")) {
    return { ok: false, value: clean, error: "Please enter a valid email address before '@'." };
  }
  if (!/^[a-z0-9._%+-]+$/.test(local)) {
    return { ok: false, value: clean, error: "Email address contains invalid characters." };
  }
  if (
    !domain ||
    domain.length < 4 ||
    domain.length > 253 ||
    domain.includes("..") ||
    !domain.includes(".") ||
    !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,24}$/.test(domain)
  ) {
    return {
      ok: false,
      value: clean,
      error: "Please enter a valid email domain (e.g. @gmail.com, @outlook.com, @yahoo.com).",
    };
  }
  return { ok: true, value: clean, error: "" };
}

/**
 * Strong password integrity validation:
 * - 8–128 characters, no spaces
 * - At least 1 uppercase letter (A–Z), 1 lowercase letter (a–z), 1 number (0–9), 1 special character
 * - Must NOT match or contain the user's email / email username
 * - Must NOT match or contain the user's name or any name word (3+ letters)
 * - Must NOT contain the user's mobile number (7+ digits)
 * - Blocks common weak passwords
 */
export function validatePassword(raw, { name = "", email = "", phone = "" } = {}) {
  const pw = String(raw ?? "");
  const lowerPw = pw.toLowerCase();
  const compactPw = lowerPw.replace(/[^a-z0-9]/g, "");

  const minLength = pw.length >= 8 && pw.length <= 128;
  const noSpaces = pw.length > 0 && !/\s/.test(pw);
  const hasUpper = /[A-Z]/.test(pw);
  const hasLower = /[a-z]/.test(pw);
  const hasNumber = /[0-9]/.test(pw);
  const hasSpecial = /[^A-Za-z0-9\s]/.test(pw);

  // Check against email & email username
  const cleanEmail = String(email || "").trim().toLowerCase();
  const emailLocal = cleanEmail.includes("@") ? cleanEmail.split("@")[0] : "";
  const cleanEmailLocalAlpha = emailLocal.replace(/[^a-z0-9]/g, "");
  let notEmail = true;
  if (pw.length > 0 && cleanEmail) {
    if (lowerPw === cleanEmail || lowerPw.includes(cleanEmail)) {
      notEmail = false;
    } else if (emailLocal.length >= 3 && lowerPw.includes(emailLocal)) {
      notEmail = false;
    } else if (cleanEmailLocalAlpha.length >= 4 && compactPw.includes(cleanEmailLocalAlpha)) {
      notEmail = false;
    }
  }

  // Check against full name & individual name words (3+ letters)
  const cleanName = String(name || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  const nameWords = cleanName.split(" ").filter((w) => w.length >= 3);
  const compactName = cleanName.replace(/[^a-z]/g, "");
  let notName = true;
  if (pw.length > 0 && cleanName) {
    if (lowerPw === cleanName || (compactName.length >= 3 && compactPw.includes(compactName))) {
      notName = false;
    } else if (nameWords.some((w) => lowerPw.includes(w))) {
      notName = false;
    }
  }

  // Check against phone digits (if provided)
  const phoneDigits = String(phone || "").replace(/\D/g, "");
  const phoneTail = phoneDigits.length >= 7 ? phoneDigits.slice(-7) : "";
  const notPhone = !phoneTail || !pw.replace(/\D/g, "").includes(phoneTail);

  const notCommon = pw.length > 0 && !COMMON_WEAK_PASSWORDS.has(lowerPw);

  const checks = {
    minLength,
    noSpaces,
    hasUpper,
    hasLower,
    hasNumber,
    hasSpecial,
    notEmail,
    notName,
    notPhone,
    notCommon,
  };

  if (!pw) return { ok: false, error: "Password is required.", checks };
  if (pw.length < 8) return { ok: false, error: "Password must be at least 8 characters long.", checks };
  if (pw.length > 128) return { ok: false, error: "Password is too long (maximum 128 characters).", checks };
  if (!noSpaces) return { ok: false, error: "Password cannot contain spaces.", checks };
  if (!hasUpper) return { ok: false, error: "Password must include at least 1 uppercase letter (A–Z).", checks };
  if (!hasLower) return { ok: false, error: "Password must include at least 1 lowercase letter (a–z).", checks };
  if (!hasNumber) return { ok: false, error: "Password must include at least 1 number (0–9).", checks };
  if (!hasSpecial) {
    return {
      ok: false,
      error: "Password must include at least 1 special character (e.g. ! @ # $ % & *).",
      checks,
    };
  }
  if (!notEmail) {
    return {
      ok: false,
      error: "Password cannot be your email address or contain your email username.",
      checks,
    };
  }
  if (!notName) {
    return {
      ok: false,
      error: "Password cannot be your name or contain your name.",
      checks,
    };
  }
  if (!notPhone) {
    return {
      ok: false,
      error: "Password cannot contain your mobile number.",
      checks,
    };
  }
  if (!notCommon) {
    return {
      ok: false,
      error: "This password is too common. Please choose a stronger unique password.",
      checks,
    };
  }

  return { ok: true, error: "", checks };
}

/** Validates complete registration submission (shared by client form & POST /api/auth/register). */
export function validateRegistrationInput(
  { name = "", email = "", phone = "", password = "", confirmPassword = "" } = {},
  { requireConfirm = false } = {}
) {
  const fieldErrors = {};

  const nameRes = validateFullName(name);
  if (!nameRes.ok) fieldErrors.name = nameRes.error;

  const emailRes = validateEmail(email);
  if (!emailRes.ok) fieldErrors.email = emailRes.error;

  const cleanPhone = String(phone || "").trim();
  if (cleanPhone && !isValidPakPhone(cleanPhone)) {
    fieldErrors.phone = "Enter a valid Pakistani mobile number, e.g. 03001234567.";
  }

  const passRes = validatePassword(password, {
    name: nameRes.value || name,
    email: emailRes.value || email,
    phone: cleanPhone,
  });
  if (!passRes.ok) fieldErrors.password = passRes.error;

  if (requireConfirm && String(confirmPassword) !== String(password)) {
    fieldErrors.confirmPassword = "Passwords do not match.";
  }

  const firstError =
    fieldErrors.name ||
    fieldErrors.email ||
    fieldErrors.phone ||
    fieldErrors.password ||
    fieldErrors.confirmPassword ||
    "";

  return {
    ok: !firstError,
    error: firstError,
    fieldErrors,
    passwordChecks: passRes.checks,
    clean: {
      name: nameRes.value,
      email: emailRes.value,
      phone: cleanPhone || null,
      password: String(password ?? ""),
    },
  };
}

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
 * Live input sanitizer for human/person name fields:
 * strips digits and special characters so ONLY letters (A–Z, a–z) and spaces can be entered.
 */
export function sanitizeNameInput(raw, maxLen = 50) {
  return String(raw ?? "")
    .replace(/[^A-Za-z ]/g, "")
    .replace(/ {2,}/g, " ")
    .replace(/^ /, "")
    .slice(0, maxLen);
}

/**
 * Live input sanitizer for mobile/phone number fields:
 * strips all letters/strings and invalid symbols so ONLY digits (and optional leading +, spaces, hyphens) can be entered.
 */
export function sanitizePhoneInput(raw, maxLen = 16) {
  const s = String(raw ?? "");
  const hasLeadingPlus = s.trimStart().startsWith("+");
  const cleaned = s
    .replace(/[^\d\s-]/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/-{2,}/g, "-")
    .replace(/^[\s-]+/, "");
  return (hasLeadingPlus ? `+${cleaned}` : cleaned).slice(0, maxLen);
}

/**
 * Strictly validates a Pakistani mobile number (rejects any letters/strings or invalid formats).
 */
export function validatePakPhone(raw, { required = true } = {}) {
  const clean = String(raw ?? "").trim();
  if (!clean) {
    if (!required) return { ok: true, value: "", error: "" };
    return { ok: false, value: "", error: "Mobile number is required (e.g. 03001234567)." };
  }
  if (/[A-Za-z]/.test(clean) || !/^[+\d\s-]+$/.test(clean)) {
    return {
      ok: false,
      value: clean,
      error: "Mobile number cannot contain letters or text — digits only (e.g. 03001234567).",
    };
  }
  if (!isValidPakPhone(clean)) {
    return {
      ok: false,
      value: clean,
      error: "Enter a valid Pakistani mobile number, e.g. 03001234567.",
    };
  }
  return { ok: true, value: clean, error: "" };
}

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

  const phoneRes = validatePakPhone(phone, { required: false });
  if (!phoneRes.ok) {
    fieldErrors.phone = phoneRes.error;
  }
  const cleanPhone = phoneRes.value;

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

/**
 * Validates a delivery street address so customers cannot enter their name,
 * email address, phone/mobile number, or bare city/province instead of a real address.
 */
export function validateStreetAddress(
  raw,
  {
    name = "",
    email = "",
    phone = "",
    accountName = "",
    accountEmail = "",
    accountPhone = "",
    city = "",
    province = "",
  } = {}
) {
  const value = String(raw || "")
    .trim()
    .replace(/\s+/g, " ");

  if (!value) {
    return {
      ok: false,
      value: "",
      error: "Please enter your complete delivery address (house #, street, block/area).",
    };
  }
  if (value.length < 5) {
    return {
      ok: false,
      value,
      error: "Please enter your complete delivery address (house #, street, block/area).",
    };
  }
  if (value.length > 300) {
    return {
      ok: false,
      value,
      error: "Delivery address is too long (maximum 300 characters).",
    };
  }

  const lower = value.toLowerCase();
  const compactAlphaNum = lower.replace(/[^a-z0-9]/g, "");

  // 1. Reject ANY email address or the user's own email / email username
  const hasAnyEmail = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(value) || /\S+@\S+/.test(value);
  if (hasAnyEmail) {
    return {
      ok: false,
      value,
      error: "Address cannot be an email address. Please enter your house #, street, and block/area.",
    };
  }
  const emailsToCheck = [email, accountEmail]
    .map((e) => String(e || "").trim().toLowerCase())
    .filter(Boolean);
  for (const em of emailsToCheck) {
    const localPart = em.includes("@") ? em.split("@")[0] : em;
    const compactLocal = localPart.replace(/[^a-z0-9]/g, "");
    if (
      lower === em ||
      lower.includes(em) ||
      (localPart.length >= 4 && (lower === localPart || compactAlphaNum === compactLocal))
    ) {
      return {
        ok: false,
        value,
        error: "Address cannot be your email address. Please enter your house #, street, and block/area.",
      };
    }
  }

  // 2. Reject ANY mobile/phone number or the customer's own phone digits
  const pakMobilePattern = /(?:^|[^\d])(?:\+?92|0092|0)?[\s.-]*3\d{2}[\s.-]*\d{3}[\s.-]*\d{4}(?:[^\d]|$)/;
  const genericPhonePattern = /(?:^|[^\d])\+?(?:\d[\s().-]*){9,15}(?:[^\d]|$)/;
  const onlyDigitsAndPunct = /^[\d\s+().-]+$/.test(value);
  if (onlyDigitsAndPunct || pakMobilePattern.test(value) || genericPhonePattern.test(value)) {
    return {
      ok: false,
      value,
      error: "Address cannot be or contain a phone/mobile number. Please enter your house #, street, and block/area.",
    };
  }
  const digitRuns = (value.match(/\d[\d\s().-]*\d/g) || []).map((s) => s.replace(/\D/g, ""));
  const phonesToCheck = [phone, accountPhone]
    .map((p) => String(p || "").replace(/\D/g, ""))
    .filter((d) => d.length >= 7);
  for (const pd of phonesToCheck) {
    const tail7 = pd.slice(-7);
    const tail10 = pd.length >= 10 ? pd.slice(-10) : pd;
    if (digitRuns.some((run) => run.includes(tail7) || run.includes(tail10))) {
      return {
        ok: false,
        value,
        error: "Address cannot contain your mobile/phone number. Please enter your house #, street, and block/area.",
      };
    }
  }

  // 3. Reject entering customer's own name (form name or account name) as the street address
  const namesToCheck = [name, accountName]
    .map((n) => String(n || "").trim().toLowerCase().replace(/\s+/g, " "))
    .filter((n) => n.length >= 2);
  const addrAlphaWords = lower
    .replace(/[^a-z\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  for (const nm of namesToCheck) {
    const nmCompact = nm.replace(/[^a-z0-9]/g, "");
    const nmWords = nm.split(" ").filter((w) => w.length >= 2);
    const fullNameRegex =
      nmWords.length >= 2
        ? new RegExp(
            `\\b${nmWords.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\s,.-]+")}\\b`,
            "i"
          )
        : null;
    const matchesFullName =
      lower === nm ||
      (nmCompact.length >= 3 && compactAlphaNum === nmCompact) ||
      Boolean(fullNameRegex && fullNameRegex.test(lower));
    const onlyNameWords =
      addrAlphaWords.length > 0 &&
      nmWords.length > 0 &&
      addrAlphaWords.every((w) => nmWords.includes(w));

    if (matchesFullName || onlyNameWords) {
      return {
        ok: false,
        value,
        error: "Address cannot be your name. Please enter your house #, street, and block/area.",
      };
    }
  }

  // 4. Require meaningful letters and disallow bare city/province only
  if ((value.match(/[A-Za-z]/g) || []).length < 3) {
    return {
      ok: false,
      value,
      error: "Please enter a valid street address (house #, street, block/area).",
    };
  }
  const cleanCity = String(city || "").trim().toLowerCase();
  const cleanProvince = String(province || "").trim().toLowerCase();
  if (
    (cleanCity && lower === cleanCity) ||
    (cleanProvince && lower === cleanProvince) ||
    (cleanCity &&
      cleanProvince &&
      (lower === `${cleanCity}, ${cleanProvince}` || lower === `${cleanCity} ${cleanProvince}`))
  ) {
    return {
      ok: false,
      value,
      error: "Please enter your house #, street, and block/area — not just your city or province.",
    };
  }

  return { ok: true, value, error: "" };
}

const CUSTOM_DUMMY_WORDS = new Set([
  "test",
  "testing",
  "asdf",
  "asdfg",
  "qwerty",
  "dummy",
  "sample",
  "none",
  "null",
  "na",
  "abc",
  "abcd",
  "xyz",
  "xxx",
  "xxxx",
  "idk",
  "nothing",
  "lorem",
  "ipsum",
  "hello",
  "hi",
]);

/**
 * Validates a Custom Order product title so the workshop receives a real item name
 * (blocks numbers-only, emails, phone numbers, repeated junk, dummy words, and customer's own name).
 */
export function validateCustomTitle(raw, { name = "", email = "", phone = "" } = {}) {
  const value = String(raw || "")
    .trim()
    .replace(/\s+/g, " ");

  if (!value) {
    return { ok: false, value: "", error: "Please enter a title / product name for your custom order." };
  }
  if (value.length < 4) {
    return { ok: false, value, error: "Title must be at least 4 characters (e.g. Custom Corner Shelf)." };
  }
  if (value.length > 120) {
    return { ok: false, value, error: "Title is too long (maximum 120 characters)." };
  }
  if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(value) || /\S+@\S+/.test(value)) {
    return { ok: false, value, error: "Title cannot be an email address. Describe the product you want made." };
  }
  const pakMobilePattern = /(?:^|[^\d])(?:\+?92|0092|0)?[\s.-]*3\d{2}[\s.-]*\d{3}[\s.-]*\d{4}(?:[^\d]|$)/;
  const genericPhonePattern = /(?:^|[^\d])\+?(?:\d[\s().-]*){9,15}(?:[^\d]|$)/;
  if (/^[\d\s+().-]+$/.test(value) || pakMobilePattern.test(value) || genericPhonePattern.test(value)) {
    return { ok: false, value, error: "Title cannot be or contain a phone number. Enter a clear product name." };
  }
  if ((value.match(/[A-Za-z]/g) || []).length < 3) {
    return { ok: false, value, error: "Please enter a clear product title using letters (e.g. 3-Tier Wall Shelf)." };
  }
  if (/([a-z0-9])\1{3,}/i.test(value.replace(/\s+/g, ""))) {
    return { ok: false, value, error: "Please enter a real product title (avoid repeated characters)." };
  }

  const lower = value.toLowerCase();
  const alphaWords = lower
    .replace(/[^a-z\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (alphaWords.length > 0 && alphaWords.every((w) => CUSTOM_DUMMY_WORDS.has(w))) {
    return { ok: false, value, error: "Please enter a real product name instead of placeholder text." };
  }

  const cleanName = String(name || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  if (cleanName.length >= 3 && lower === cleanName) {
    return { ok: false, value, error: "Title cannot be your own name — enter what product you want made." };
  }
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (cleanEmail && lower === cleanEmail) {
    return { ok: false, value, error: "Title cannot be your email address." };
  }
  const cleanPhone = String(phone || "").replace(/\D/g, "");
  if (cleanPhone.length >= 7 && value.replace(/\D/g, "").includes(cleanPhone.slice(-7))) {
    return { ok: false, value, error: "Title cannot contain your mobile number." };
  }

  return { ok: true, value, error: "" };
}

/**
 * Validates Custom Order workshop description so craftsmen receive actionable specs
 * (dimensions, material, finish/color, quantity) — blocks short/gibberish/spam entries.
 */
export function validateCustomDescription(raw, { name = "", email = "", phone = "" } = {}) {
  const value = String(raw || "")
    .trim()
    .replace(/[ \t]+/g, " ");

  if (!value) {
    return {
      ok: false,
      value: "",
      error: "Please describe your custom design (size/dimensions, finish/colour, material, and quantity).",
    };
  }
  if (value.length < 20) {
    return {
      ok: false,
      value,
      error: "Please provide more workshop detail (at least 20 characters: size/dimensions, colour/finish, material, and quantity).",
    };
  }
  if (value.length > 2500) {
    return { ok: false, value, error: "Description is too long (maximum 2500 characters)." };
  }
  if ((value.match(/[A-Za-z]/g) || []).length < 15) {
    return {
      ok: false,
      value,
      error: "Please write a clear description in words (dimensions, finish/colour, material, and quantity).",
    };
  }
  if (/([a-z0-9])\1{4,}/i.test(value.replace(/\s+/g, ""))) {
    return { ok: false, value, error: "Please enter accurate design details (avoid repeated characters)." };
  }

  const lower = value.toLowerCase();
  const cleanName = String(name || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanPhone = String(phone || "").replace(/\D/g, "");
  if ((cleanName && lower === cleanName) || (cleanEmail && lower === cleanEmail)) {
    return {
      ok: false,
      value,
      error: "Please enter your design specifications, not your personal name or email.",
    };
  }
  if (cleanPhone.length >= 7 && value.replace(/[^0-9]/g, "") === cleanPhone) {
    return { ok: false, value, error: "Please enter your design details, not just a phone number." };
  }

  const words = lower
    .replace(/[^a-z\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  const uniqueWords = new Set(words);
  if (words.length < 4 || uniqueWords.size < 3) {
    return {
      ok: false,
      value,
      error: "Please describe your design clearly in at least 4 words (e.g. dimensions, colour/finish, material, quantity).",
    };
  }
  if (words.every((w) => CUSTOM_DUMMY_WORDS.has(w))) {
    return {
      ok: false,
      value,
      error: "Please enter real design specifications instead of placeholder text.",
    };
  }

  return { ok: true, value, error: "" };
}

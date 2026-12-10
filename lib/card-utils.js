// PCI-safe card validation & formatting utilities (browser + server safe).
// Never store full card numbers or CVV codes in database or logs.

const KNOWN_TEST_CARDS = new Set([
  "4242424242424242",
  "4000056655665556",
  "4012888888881881",
  "5555555555554444",
  "5105105105105100",
  "378282246310005",
  "371449635398431",
]);

export function stripCardDigits(value) {
  return String(value || "").replace(/\D/g, "");
}

export function formatCardNumber(value) {
  const digits = stripCardDigits(value).slice(0, 19);
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
}

export function detectCardBrand(value) {
  const d = stripCardDigits(value);
  if (/^4/.test(d)) return "Visa";
  if (/^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d{2}|27[01]\d|2720)/.test(d)) return "Mastercard";
  if (/^62/.test(d)) return "UnionPay";
  if (/^(2205|58)/.test(d)) return "PayPak";
  if (/^3[47]/.test(d)) return "Amex";
  return "Card";
}

export function isKnownTestCard(value) {
  return KNOWN_TEST_CARDS.has(stripCardDigits(value));
}

export function isRepeatedOrTrivialDigits(value) {
  const d = stripCardDigits(value);
  if (!d) return false;
  if (/^(\d)\1+$/.test(d)) return true;
  if ("01234567890123456789".includes(d) || "98765432109876543210".includes(d)) return true;
  return false;
}

/** Expected valid card digit lengths by card network. */
export function isValidCardLengthForBrand(digits, brand) {
  const len = digits.length;
  switch (brand) {
    case "Amex":
      return len === 15;
    case "Visa":
      return len === 16 || len === 19 || len === 13;
    case "Mastercard":
      return len === 16;
    case "PayPak":
      return len === 16;
    case "UnionPay":
      return len >= 16 && len <= 19;
    default:
      return false;
  }
}

/** Expected CVV / CVC length by card network (4 digits for Amex, 3 for Visa/Mastercard/PayPak/UnionPay). */
export function expectedCvvLength(brand) {
  return brand === "Amex" ? 4 : 3;
}

/** Standard Luhn checksum validation for 13–19 digit payment cards. */
export function isValidLuhn(value) {
  const digits = stripCardDigits(value);
  if (digits.length < 13 || digits.length > 19) return false;
  if (isRepeatedOrTrivialDigits(digits)) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = parseInt(digits[i], 10);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function normalizeExpYear(year) {
  const s = String(year || "").trim();
  if (!/^\d{2}$|^\d{4}$/.test(s)) return NaN;
  const y = parseInt(s, 10);
  if (!Number.isFinite(y)) return NaN;
  return s.length === 2 ? 2000 + y : y;
}

export function isValidExpiry(expMonth, expYear, now = new Date()) {
  const m = parseInt(String(expMonth || "").trim(), 10);
  const y = normalizeExpYear(expYear);
  const curY = now.getFullYear();
  const curM = now.getMonth() + 1;
  if (!Number.isFinite(m) || m < 1 || m > 12) return false;
  if (!Number.isFinite(y) || y < curY || y > curY + 15) return false;
  return y > curY || (y === curY && m >= curM);
}

/**
 * Strictly validates card input (name, card network, exact length, Luhn checksum, expiry, and exact CVV length).
 * Returns field-level errors for live UI feedback and only safe masked metadata on success.
 * Raw card number and CVV are discarded immediately after validation.
 */
export function validateCardInput(input = {}, now = new Date(), { rejectTestCards = false } = {}) {
  const holderName = String(input.holderName || "").trim();
  const digits = stripCardDigits(input.number);
  const cvv = stripCardDigits(input.cvv);
  const rawMonth = String(input.expMonth || "").trim();
  const rawYear = String(input.expYear || "").trim();
  const expMonth = parseInt(rawMonth, 10);
  const expYear = normalizeExpYear(rawYear);
  const brand = detectCardBrand(digits);
  const fieldErrors = {};

  if (
    holderName.length < 3 ||
    holderName.length > 50 ||
    (holderName.match(/[A-Za-z]/g) || []).length < 3 ||
    !/^[A-Za-z]+(?: [A-Za-z]+)*$/.test(holderName.replace(/\s+/g, " "))
  ) {
    fieldErrors.holderName = "Enter the full cardholder name as shown on your card (letters and spaces only, no numbers or symbols).";
  }

  if (!digits) {
    fieldErrors.number = "Please enter your card number.";
  } else if (brand === "Card") {
    fieldErrors.number = "Unsupported card number — enter a valid Visa, Mastercard, PayPak, UnionPay, or Amex card.";
  } else if (isRepeatedOrTrivialDigits(digits)) {
    fieldErrors.number = "Invalid card number — repeated or sequential digits are not valid cards.";
  } else if (!isValidCardLengthForBrand(digits, brand)) {
    fieldErrors.number = `${brand} card numbers must be ${brand === "Amex" ? "15" : "16"} digits.`;
  } else if (!isValidLuhn(digits)) {
    fieldErrors.number = "Invalid card number (check digit failed). Please re-check the digits on your card.";
  } else if (rejectTestCards && isKnownTestCard(digits)) {
    fieldErrors.number = "Test card numbers cannot be used for real payments. Please enter your actual debit/credit card.";
  }

  const curY = now.getFullYear();
  const curM = now.getMonth() + 1;
  if (!rawMonth || !/^\d{1,2}$/.test(rawMonth) || !Number.isFinite(expMonth) || expMonth < 1 || expMonth > 12) {
    fieldErrors.expMonth = "Enter a valid expiry month (01 to 12).";
  }
  if (!rawYear || !Number.isFinite(expYear) || expYear < curY || expYear > curY + 15) {
    fieldErrors.expYear = `Enter a valid expiry year (${curY} to ${curY + 15}).`;
  } else if (!fieldErrors.expMonth && expYear === curY && expMonth < curM) {
    fieldErrors.expMonth = "This card has already expired. Please use a valid card.";
  }

  const reqCvvLen = expectedCvvLength(brand);
  if (!cvv || cvv.length !== reqCvvLen) {
    fieldErrors.cvv = `Enter a valid ${reqCvvLen}-digit security code (CVV) for ${brand === "Card" ? "your card" : brand}.`;
  }

  const firstError =
    fieldErrors.holderName || fieldErrors.number || fieldErrors.expMonth || fieldErrors.expYear || fieldErrors.cvv;
  if (firstError) {
    return { valid: false, error: firstError, fieldErrors };
  }

  const last4 = digits.slice(-4);
  return {
    valid: true,
    card: {
      holderName,
      brand,
      last4,
      expMonth,
      expYear,
    },
  };
}

export function makeCardFingerprint(userId, brand, last4, expMonth, expYear) {
  return `${userId}:${brand}:${last4}:${String(expMonth).padStart(2, "0")}:${expYear}`;
}

export function formatCardLabel(card) {
  if (!card) return "Card";
  const mm = String(card.expMonth || "").padStart(2, "0");
  const yy = String(card.expYear || "").slice(-2);
  return `${card.brand || "Card"} •••• ${card.last4}${card.expMonth && card.expYear ? ` (${mm}/${yy})` : ""}`;
}

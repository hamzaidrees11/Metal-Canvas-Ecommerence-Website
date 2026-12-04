// PCI-safe card validation & formatting utilities (browser + server safe).
// Never store full card numbers or CVV codes in database or logs.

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

/** Standard Luhn checksum validation for 13–19 digit payment cards. */
export function isValidLuhn(value) {
  const digits = stripCardDigits(value);
  if (digits.length < 13 || digits.length > 19) return false;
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
  const y = parseInt(String(year || "").trim(), 10);
  if (!Number.isFinite(y)) return NaN;
  return y < 100 ? 2000 + y : y;
}

export function isValidExpiry(expMonth, expYear, now = new Date()) {
  const m = parseInt(String(expMonth || "").trim(), 10);
  const y = normalizeExpYear(expYear);
  if (!Number.isFinite(m) || m < 1 || m > 12) return false;
  if (!Number.isFinite(y) || y < 2020 || y > 2099) return false;
  const curY = now.getFullYear();
  const curM = now.getMonth() + 1;
  return y > curY || (y === curY && m >= curM);
}

/**
 * Validates card input and returns only safe masked metadata (brand, last4, expiry, holder).
 * Raw card number and CVV are discarded immediately after validation.
 */
export function validateCardInput(input = {}, now = new Date()) {
  const holderName = String(input.holderName || "").trim();
  const digits = stripCardDigits(input.number);
  const cvv = stripCardDigits(input.cvv);
  const expMonth = parseInt(String(input.expMonth || "").trim(), 10);
  const expYear = normalizeExpYear(input.expYear);

  if (holderName.length < 2 || holderName.length > 100) {
    return { error: "Please enter the cardholder name as shown on your card." };
  }
  if (!isValidLuhn(digits)) {
    return { error: "Please enter a valid Visa, Mastercard, PayPak, or UnionPay card number." };
  }
  if (!isValidExpiry(expMonth, expYear, now)) {
    return { error: "Card expiry date is invalid or expired." };
  }
  if (cvv.length < 3 || cvv.length > 4) {
    return { error: "Enter a valid 3 or 4 digit security code (CVV)." };
  }

  const brand = detectCardBrand(digits);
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

// Strict Bank Transfer (IBFT / Raast) validation utilities (browser + server safe).

export const PAKISTAN_BANKS = [
  "Meezan Bank",
  "HBL (Habib Bank)",
  "UBL",
  "MCB Bank",
  "Allied Bank (ABL)",
  "Bank Alfalah",
  "Askari Bank",
  "Faysal Bank",
  "Bank Al Habib",
  "Standard Chartered",
  "National Bank (NBP)",
  "Bank of Punjab (BOP)",
  "HabibMetro",
  "JS Bank",
  "Soneri Bank",
  "Dubai Islamic Bank",
  "BankIslami",
  "SadaPay",
  "NayaPay",
  "Raast (Instant Transfer)",
  "Other Pakistani Bank",
];

const BLOCKED_DUMMY_WORDS = [
  "test",
  "fake",
  "dummy",
  "sample",
  "asdf",
  "qwerty",
  "none",
  "null",
  "paid",
  "sent",
  "done",
  "xxxx",
];

const TRIVIAL_SEQUENCES = new Set([
  "012345",
  "0123456",
  "01234567",
  "012345678",
  "0123456789",
  "123456",
  "1234567",
  "12345678",
  "123456789",
  "1234567890",
  "654321",
  "7654321",
  "87654321",
  "987654",
  "9876543",
  "98765432",
  "987654321",
  "112233",
  "11223344",
  "121212",
  "123123",
  "000000",
]);

/**
 * Validates a Pakistani Bank Transfer (IBFT / Raast / STAN / RRN) transaction reference ID.
 * Rejects short, non-numeric, repeated, sequential, or obvious dummy values.
 */
export function validateBankReference(rawRef) {
  const ref = String(rawRef || "").trim().replace(/\s+/g, " ");
  if (!ref) {
    return { ok: false, error: "Please enter your Bank Transfer Transaction Reference / TID." };
  }
  if (ref.length < 6 || ref.length > 48) {
    return {
      ok: false,
      error: "Bank Transfer Reference / TID must be 6 to 48 characters (e.g. IBFT-84920194 or your bank's RRN/STAN).",
    };
  }
  if (!/^[A-Za-z0-9\s\-/_#]+$/.test(ref)) {
    return {
      ok: false,
      error: "Bank Transfer Reference contains invalid symbols. Use only letters, numbers, dashes, or slashes.",
    };
  }

  const lower = ref.toLowerCase();
  for (const bad of BLOCKED_DUMMY_WORDS) {
    if (lower === bad || new RegExp(`(^|[^a-z])${bad}([^a-z]|$)`).test(lower)) {
      return {
        ok: false,
        error: "Please enter your real bank transaction ID (IBFT / Raast reference) — placeholder text is not accepted.",
      };
    }
  }

  const digitsOnly = ref.replace(/\D/g, "");
  if (digitsOnly.length < 4) {
    return {
      ok: false,
      error: "Bank Transfer Reference must include at least 4 transaction digits (e.g. IBFT-84920194 or 12-digit RRN).",
    };
  }
  if (/^(\d)\1+$/.test(digitsOnly)) {
    return {
      ok: false,
      error: "Please enter a genuine bank transaction reference — repeated digits like 000000 or 111111 are invalid.",
    };
  }
  if (TRIVIAL_SEQUENCES.has(digitsOnly)) {
    return {
      ok: false,
      error: "Please enter a genuine bank transaction reference — sequential dummy numbers like 123456 are not accepted.",
    };
  }

  return { ok: true, reference: ref };
}

function isAllowedReceiptImageUrl(rawUrl) {
  const s = String(rawUrl || "").trim();
  if (!s || s.length > 400) return false;
  if (/^\/api\/uploads\/[a-zA-Z0-9._-]+$/.test(s)) return true;
  try {
    const u = new URL(s);
    return u.protocol === "https:" && u.hostname === "res.cloudinary.com";
  } catch {
    return false;
  }
}

/**
 * Validates complete Bank Transfer submission (sender bank, account title, and either mandatory
 * uploaded payment receipt image OR legacy IBFT/Raast reference).
 * Produces a clean structured string stored in Order.paymentRef / CustomRequest.*PaymentRef.
 */
export function validateBankTransferInput(
  { senderBank = "", senderName = "", paymentRef = "", receiptImage = "" } = {},
  { requireSenderDetails = true, requireReceipt = false, requireRef = !requireReceipt } = {}
) {
  const fieldErrors = {};
  const cleanBank = String(senderBank || "").trim();
  const cleanName = String(senderName || "").trim();
  const cleanReceipt = String(receiptImage || "").trim();

  if (requireSenderDetails) {
    if (cleanBank.length < 3) {
      fieldErrors.senderBank = "Please select the bank you transferred from.";
    }
    if (
      cleanName.length < 3 ||
      cleanName.length > 50 ||
      (cleanName.match(/[A-Za-z]/g) || []).length < 3 ||
      !/^[A-Za-z]+(?: [A-Za-z]+)*$/.test(cleanName.replace(/\s+/g, " "))
    ) {
      fieldErrors.senderName = "Enter the sender's bank account title (letters and spaces only, no numbers or symbols).";
    }
  }

  if (requireReceipt) {
    if (!cleanReceipt) {
      fieldErrors.receiptImage = "Please upload your Bank Transfer payment receipt screenshot or photo (required).";
    } else if (!isAllowedReceiptImageUrl(cleanReceipt)) {
      fieldErrors.receiptImage = "Uploaded payment receipt must be a valid JPG, PNG, or WebP image.";
    }
  } else if (cleanReceipt && !isAllowedReceiptImageUrl(cleanReceipt)) {
    fieldErrors.receiptImage = "Uploaded payment receipt must be a valid JPG, PNG, or WebP image.";
  }

  let refValue = "";
  if (requireRef) {
    const refCheck = validateBankReference(paymentRef);
    if (!refCheck.ok) {
      fieldErrors.paymentRef = refCheck.error;
    } else {
      refValue = refCheck.reference;
    }
  }

  const firstError =
    fieldErrors.senderBank || fieldErrors.senderName || fieldErrors.receiptImage || fieldErrors.paymentRef || null;
  if (firstError) {
    return { ok: false, error: firstError, fieldErrors };
  }

  const parts = [];
  if (cleanBank) parts.push(cleanBank);
  if (cleanName) parts.push(cleanName);
  if (refValue) parts.push(`TID: ${refValue}`);
  if (cleanReceipt) parts.push(`Receipt: ${cleanReceipt}`);

  const formattedRef = parts.join(" · ");

  return {
    ok: true,
    senderBank: cleanBank,
    senderName: cleanName,
    reference: refValue,
    receiptImage: cleanReceipt,
    formattedRef: formattedRef.slice(0, 480),
  };
}

/**
 * Splits a stored bank paymentRef string into a clean readable summary and optional receipt image URL.
 */
export function parseBankPaymentRef(rawRef) {
  const raw = String(rawRef || "").trim();
  if (!raw) return { summary: "", receiptUrl: "" };
  const match = raw.match(/(?:\s*·\s*)?Receipt:\s*(\S+)$/i);
  if (!match) return { summary: raw, receiptUrl: "" };
  const receiptUrl = match[1].trim();
  const summary = raw.slice(0, match.index).trim();
  return {
    summary,
    receiptUrl: isAllowedReceiptImageUrl(receiptUrl) ? receiptUrl : "",
  };
}

/**
 * Extracts ONLY the paste-ready bank account number or Pakistani IBAN from a bank instructions note
 * (never copies surrounding bank name, account title, or instruction text).
 */
export function extractBankAccountNumber(rawText) {
  const text = String(rawText || "").trim();
  if (!text) return "";

  // 1. Pakistani IBAN (PK + 2 check digits + 4 bank letters + 16 digits = 24 chars, with optional spaces/dashes)
  const ibanMatch = text.match(/\bPK\d{2}[\s-]?[A-Za-z]{4}(?:[\s-]?\d){16}\b/i);
  if (ibanMatch) {
    return ibanMatch[0].replace(/[\s-]+/g, "").toUpperCase();
  }

  // 2. Explicitly labeled account number or Raast ID (e.g. "Account No: 0123-45678901-03", "A/C # 02190105432198", "Raast ID: 03001234567")
  const labeledMatch = text.match(
    /(?:iban|account(?:\s*(?:no\.?|number|#))?|a\/c(?:\s*(?:no\.?|#))?|acc\.?(?:\s*(?:no\.?|#))?|raast(?:\s*id)?)\s*[:#-]?\s*([A-Za-z0-9][A-Za-z0-9\s-]{7,30}\d)/i
  );
  if (labeledMatch) {
    const cleaned = labeledMatch[1].replace(/[\s-]+/g, "");
    if (cleaned.replace(/\D/g, "").length >= 8) return cleaned;
  }

  // 3. Any standalone 10–24 digit bank account number (allowing spaces or dashes between digit groups)
  const numberMatches = text.match(/\b\d(?:[\s-]?\d){9,23}\b/g);
  if (numberMatches && numberMatches.length > 0) {
    // Prefer the longest numeric sequence (standard bank account numbers are 11–16+ digits)
    const best = numberMatches
      .map((m) => m.replace(/[\s-]+/g, ""))
      .sort((a, b) => b.length - a.length)[0];
    if (best && best.length >= 10) return best;
  }

  return "";
}

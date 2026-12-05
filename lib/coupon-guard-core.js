// Pure, test-safe anti-abuse fingerprinting & canonicalization for first-order coupons.
// Prevents a single buyer from farming WELCOME10 across multiple emails/accounts by
// normalizing Gmail dot/plus aliases, Pakistani phone numbers, delivery addresses,
// signed HttpOnly device tokens, PCI-safe card fingerprints, and short-window IP hashes.
import crypto from "node:crypto";
import { normalizePakPhone } from "./store.js";

const ADDRESS_ABBR = {
  h: "house",
  hs: "house",
  hno: "house",
  house: "house",
  st: "street",
  str: "street",
  street: "street",
  rd: "road",
  road: "road",
  blk: "block",
  block: "block",
  sec: "sector",
  sect: "sector",
  sector: "sector",
  ph: "phase",
  phase: "phase",
  apt: "flat",
  apartment: "flat",
  flat: "flat",
  fl: "flat",
  flr: "floor",
  floor: "floor",
  ave: "avenue",
  avenue: "avenue",
  ext: "extension",
  extension: "extension",
  tw: "town",
  town: "town",
  no: "",
  num: "",
  number: "",
};

/**
 * Canonicalizes an email address to catch Gmail dot-tricks and +alias farming.
 * Example: "H.a.m.z.a+shop2@googlemail.com" -> "hamza@gmail.com"
 */
export function canonicalizeEmail(email) {
  const raw = String(email || "").trim().toLowerCase();
  const at = raw.indexOf("@");
  if (at <= 0 || at === raw.length - 1) return "";
  let local = raw.slice(0, at);
  let domain = raw.slice(at + 1);
  if (domain === "googlemail.com") domain = "gmail.com";

  // Strip +tag alias on all major providers
  const plus = local.indexOf("+");
  if (plus > 0) local = local.slice(0, plus);

  // Gmail ignores all dots in the local part
  if (domain === "gmail.com") {
    local = local.replace(/\./g, "");
  }

  return local && domain ? `${local}@${domain}` : "";
}

/**
 * Normalizes a Pakistani / English street address + city + province so trivial rewording
 * ("House # 14-B, St. 5, Blk C, Model Town, Lahore" vs "h 14 b street 5 block c model town lahore")
 * produces the exact same canonical fingerprint.
 */
export function normalizeDeliveryAddress(address, city = "", province = "") {
  const cleanAddr = String(address || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .map((tok) => (Object.prototype.hasOwnProperty.call(ADDRESS_ABBR, tok) ? ADDRESS_ABBR[tok] : tok))
    .filter(Boolean)
    .join(" ");

  const cleanCity = String(city || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const cleanProv = String(province || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleanAddr.length < 4 || cleanCity.length < 2) return "";
  return `${cleanAddr}|${cleanCity}|${cleanProv}`;
}

/** Keyed HMAC-SHA256 hash so no raw PII, IP, or card details are persisted in the anti-abuse ledger. */
export function hmacSignal(namespace, value, secret) {
  const v = String(value || "").trim();
  if (!v) return "";
  return crypto
    .createHmac("sha256", String(secret || "dev-only-secret-change-me"))
    .update(`${namespace}:${v}`)
    .digest("hex");
}

/** PCI-safe card key shared across newly entered cards and saved cards (never stores PAN/CVV). */
export function cardSignalKey(cardMeta) {
  if (!cardMeta || !cardMeta.last4) return "";
  const brand = String(cardMeta.brand || "CARD").toUpperCase();
  const last4 = String(cardMeta.last4).replace(/\D/g, "").slice(-4);
  const expMonth = Number(cardMeta.expMonth || 0);
  const expYear = Number(cardMeta.expYear || 0);
  if (last4.length !== 4 || !expMonth || !expYear) return "";
  return `${brand}:${last4}:${expMonth}:${expYear}`;
}

/** Builds all privacy-preserving anti-abuse hashes for a customer/order attempt. */
export function buildAntiAbuseFingerprints(
  { email = "", phone = "", address = "", city = "", province = "", deviceId = "", cardMeta = null, ip = "" } = {},
  secret = "dev-only-secret-change-me"
) {
  const canonEmail = canonicalizeEmail(email);
  const normPhone = normalizePakPhone(phone);
  const normAddr = normalizeDeliveryAddress(address, city, province);
  const cardKey = cardSignalKey(cardMeta);
  const cleanIp = String(ip || "").trim();
  const validIp = cleanIp && cleanIp !== "unknown" ? cleanIp : "";

  return {
    emailHash: canonEmail ? hmacSignal("email", canonEmail, secret) : "",
    phoneHash: normPhone && normPhone.length >= 10 ? hmacSignal("phone", normPhone, secret) : "",
    addressHash: normAddr ? hmacSignal("addr", normAddr, secret) : "",
    deviceHash: deviceId ? hmacSignal("dev", deviceId, secret) : "",
    cardHash: cardKey ? hmacSignal("card", cardKey, secret) : "",
    ipHash: validIp ? hmacSignal("ip", validIp, secret) : "",
  };
}

/** Creates a random 128-bit device identifier. */
export function createDeviceId() {
  return crypto.randomBytes(16).toString("hex");
}

/** Signs a device ID for an HttpOnly tamper-proof cookie (mc_did). */
export function signDeviceId(deviceId, secret) {
  const clean = String(deviceId || "").trim();
  if (!/^[a-f0-9]{16,64}$/i.test(clean)) return "";
  const sig = hmacSignal("did", clean, secret).slice(0, 32);
  return `${clean}.${sig}`;
}

/** Verifies a signed mc_did cookie value using constant-time comparison. Returns deviceId or "". */
export function verifyDeviceCookie(cookieValue, secret) {
  const raw = String(cookieValue || "").trim();
  const dot = raw.indexOf(".");
  if (dot <= 0) return "";
  const id = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  if (!/^[a-f0-9]{16,64}$/i.test(id) || !/^[a-f0-9]{32}$/i.test(sig)) return "";
  const expected = hmacSignal("did", id, secret).slice(0, 32);
  try {
    const a = Buffer.from(sig, "hex");
    const b = Buffer.from(expected, "hex");
    return a.length === b.length && crypto.timingSafeEqual(a, b) ? id : "";
  } catch {
    return "";
  }
}

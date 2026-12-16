// Pure client + server + test-safe validation & parsing for Completed Custom Projects Showcase.
// Persisted in StoreSetting (key: "customShowcaseItems") with zero DB schema migrations.

import { isSafeMediaUrl } from "./store.js";

export const CUSTOM_SHOWCASE_KEY = "customShowcaseItems";
export const MAX_SHOWCASE_ITEMS = 60;

function cleanText(val, maxLen = 120) {
  return String(val ?? "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, maxLen);
}

function makeShowcaseId() {
  return `cs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function sanitizeShowcaseImages(rawImages) {
  const arr = Array.isArray(rawImages)
    ? rawImages
    : typeof rawImages === "string" && rawImages.trim()
    ? [rawImages.trim()]
    : [];
  const seen = new Set();
  const out = [];
  for (const raw of arr) {
    const u = String(raw || "").trim();
    if (!u || !isSafeMediaUrl(u) || seen.has(u)) continue;
    seen.add(u);
    out.push(u.slice(0, 500));
    if (out.length >= 4) break;
  }
  return out;
}

/**
 * Validates and sanitizes an admin-submitted Completed Custom Project showcase item.
 * Returns { ok, error, item }.
 */
export function validateShowcaseInput(raw, { existingId = "", existingCreatedAt = "" } = {}) {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Invalid showcase project data.", item: null };
  }

  const title = cleanText(raw.title, 120);
  const details = cleanText(raw.details ?? raw.description, 1500);
  const images = sanitizeShowcaseImages(raw.images?.length ? raw.images : raw.image);
  const material = cleanText(raw.material, 80);
  const dimensions = cleanText(raw.dimensions, 80);
  const finish = cleanText(raw.finish, 80);
  const city = cleanText(raw.city, 60);
  const published = raw.published !== false;

  if (title.length < 3) {
    return { ok: false, error: "Please enter a clear project title (at least 3 characters).", item: null };
  }
  if (details.length < 5) {
    return {
      ok: false,
      error: "Please enter project details / description (at least 5 characters) so customers understand the craftsmanship.",
      item: null,
    };
  }
  if (images.length === 0) {
    return { ok: false, error: "Please upload at least 1 photo of the completed custom product.", item: null };
  }

  let price = null;
  if (raw.price !== undefined && raw.price !== null && String(raw.price).trim() !== "") {
    const parsedPrice = Math.round(Number(raw.price));
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0 || parsedPrice > 50_000_000) {
      return { ok: false, error: "Approximate price must be a valid PKR amount (or leave blank).", item: null };
    }
    price = parsedPrice > 0 ? parsedPrice : null;
  }

  const id =
    cleanText(existingId || raw.id, 48).replace(/[^a-zA-Z0-9_-]/g, "") || makeShowcaseId();
  const createdAt =
    existingCreatedAt && !Number.isNaN(Date.parse(existingCreatedAt))
      ? existingCreatedAt
      : typeof raw.createdAt === "string" && !Number.isNaN(Date.parse(raw.createdAt))
      ? raw.createdAt
      : new Date().toISOString();

  return {
    ok: true,
    error: null,
    item: {
      id,
      title,
      details,
      images,
      material,
      dimensions,
      finish,
      city,
      price,
      published,
      createdAt,
    },
  };
}

/** Safely parses a raw JSON string or array from StoreSetting into clean showcase items. */
export function parseShowcaseItems(raw) {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      return [];
    }
  }

  const seen = new Set();
  const items = [];
  for (const entry of list) {
    const res = validateShowcaseInput(entry);
    if (!res.ok || !res.item || seen.has(res.item.id)) continue;
    seen.add(res.item.id);
    items.push(res.item);
    if (items.length >= MAX_SHOWCASE_ITEMS) break;
  }
  return items;
}

export function getPublishedShowcaseItems(items) {
  return (Array.isArray(items) ? items : []).filter((it) => it && it.published !== false);
}

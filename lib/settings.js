import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { prisma } from "./prisma";
import { DEFAULT_STORE } from "./store";
import { CACHE_TAGS, invalidateCacheTags, safeRevalidatePath } from "./cache";

const ALLOWED_KEYS = [
  "storeName",
  "tagline",
  "phone",
  "email",
  "city",
  "freeShippingThreshold",
  "shippingFee",
  "bankNote",
  "bingVerification",
  "googleVerification",
  "showBrowseCategories",
  "cardPaymentEnabled",
];

function sanitizeVerifyToken(raw) {
  return String(raw || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 128);
}

function parseStoreSettings(map) {
  const threshold = parseInt(map.freeShippingThreshold, 10);
  const fee = parseInt(map.shippingFee, 10);
  return {
    storeName: map.storeName || DEFAULT_STORE.storeName,
    tagline: map.tagline || DEFAULT_STORE.tagline,
    phone: map.phone || DEFAULT_STORE.phone,
    email: map.email || DEFAULT_STORE.email,
    city: map.city || DEFAULT_STORE.city,
    freeShippingThreshold:
      Number.isFinite(threshold) && threshold >= 0 ? threshold : DEFAULT_STORE.freeShippingThreshold,
    shippingFee: Number.isFinite(fee) && fee >= 0 ? fee : DEFAULT_STORE.shippingFee,
    bankNote: map.bankNote || DEFAULT_STORE.bankNote,
    bingVerification: sanitizeVerifyToken(map.bingVerification),
    googleVerification: sanitizeVerifyToken(map.googleVerification),
    showBrowseCategories: map.showBrowseCategories === "true",
    cardPaymentEnabled: map.cardPaymentEnabled === "true",
  };
}

// Single shared Data Cache read for both store settings and siteContent JSON so a page load
// never fires 8-9 duplicate StoreSetting queries across RootLayout, Header, Footer, and Page.
const fetchStoreSettingsMapCached = unstable_cache(
  async () => {
    const rows = await prisma.storeSetting.findMany({
      select: { key: true, value: true },
    });
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  },
  ["store-settings-map-v1"],
  {
    tags: [CACHE_TAGS.SETTINGS, CACHE_TAGS.CONTENT],
    revalidate: 300,
  }
);

/** Per-request memoized + cross-request cached StoreSetting map. Throws on DB failure so defaults are never cached. */
export const getStoreSettingsMap = cache(async () => fetchStoreSettingsMapCached());

/** Loads editable store settings from cache/DB with safe defaults. */
export const getStoreSettings = cache(async () => {
  try {
    const map = await getStoreSettingsMap();
    return parseStoreSettings(map);
  } catch {
    return { ...DEFAULT_STORE };
  }
});

export async function saveStoreSettings(input) {
  const entries = [];
  for (const key of ALLOWED_KEYS) {
    if (input[key] !== undefined) {
      let val = String(input[key]).trim();
      if (key === "freeShippingThreshold" || key === "shippingFee") {
        const num = parseInt(val, 10);
        if (!Number.isFinite(num) || num < 0) continue;
        val = String(num);
      } else if (key === "bingVerification" || key === "googleVerification") {
        val = sanitizeVerifyToken(val);
      } else if (key === "showBrowseCategories" || key === "cardPaymentEnabled") {
        val = input[key] === true || val === "true" ? "true" : "false";
      }
      entries.push([key, val]);
    }
  }
  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.storeSetting.upsert({
        where: { key },
        update: { value },
        create: { key, value },
      })
    )
  );
  invalidateCacheTags(CACHE_TAGS.SETTINGS);
  safeRevalidatePath("/", "layout");

  const rows = await prisma.storeSetting.findMany({
    where: { key: { in: ALLOWED_KEYS } },
    select: { key: true, value: true },
  });
  return parseStoreSettings(Object.fromEntries(rows.map((r) => [r.key, r.value])));
}

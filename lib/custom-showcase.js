import "server-only";
import { cache } from "react";
import { prisma } from "./prisma";
import { getStoreSettingsMap } from "./settings";
import { CACHE_TAGS, invalidateCacheTags, safeRevalidatePath } from "./cache";
import {
  CUSTOM_SHOWCASE_KEY,
  MAX_SHOWCASE_ITEMS,
  getPublishedShowcaseItems,
  parseShowcaseItems,
} from "./custom-showcase-core";

/** Reads completed custom showcase projects from the shared cached StoreSetting map (zero extra DB query). */
export const getCustomShowcaseItems = cache(async ({ publishedOnly = false } = {}) => {
  try {
    const map = await getStoreSettingsMap();
    const items = parseShowcaseItems(map?.[CUSTOM_SHOWCASE_KEY]);
    return publishedOnly ? getPublishedShowcaseItems(items) : items;
  } catch {
    return [];
  }
});

/** Reads fresh uncached showcase items directly from PostgreSQL for Admin write operations. */
export async function getFreshCustomShowcaseItems() {
  const row = await prisma.storeSetting.findUnique({ where: { key: CUSTOM_SHOWCASE_KEY } });
  return parseShowcaseItems(row?.value);
}

export async function saveCustomShowcaseItems(items) {
  const cleaned = parseShowcaseItems(items).slice(0, MAX_SHOWCASE_ITEMS);
  await prisma.storeSetting.upsert({
    where: { key: CUSTOM_SHOWCASE_KEY },
    update: { value: JSON.stringify(cleaned) },
    create: { key: CUSTOM_SHOWCASE_KEY, value: JSON.stringify(cleaned) },
  });
  invalidateCacheTags(CACHE_TAGS.SETTINGS, CACHE_TAGS.CONTENT);
  safeRevalidatePath("/custom-design");
  safeRevalidatePath("/admin/custom-orders");
  return cleaned;
}

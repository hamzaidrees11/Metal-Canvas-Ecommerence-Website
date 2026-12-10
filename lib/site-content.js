import "server-only";
import { cache } from "react";
import { prisma } from "./prisma";
import { getStoreSettingsMap } from "./settings";
import { DEFAULT_SITE_CONTENT, FONT_PRESETS, THEME_PRESETS, mergeSiteContent } from "./site-content-defaults";
import { CACHE_TAGS, invalidateCacheTags, safeRevalidatePath } from "./cache";

const SETTING_KEY = "siteContent";

/** Reads siteContent from the shared cached StoreSetting map (zero extra DB query). */
export const getSiteContent = cache(async () => {
  try {
    const map = await getStoreSettingsMap();
    const raw = map?.[SETTING_KEY];
    if (!raw) return mergeSiteContent(null);
    return mergeSiteContent(JSON.parse(raw));
  } catch {
    return mergeSiteContent(null);
  }
});

export async function saveSiteContent(input) {
  const merged = mergeSiteContent(input);
  await prisma.storeSetting.upsert({
    where: { key: SETTING_KEY },
    update: { value: JSON.stringify(merged) },
    create: { key: SETTING_KEY, value: JSON.stringify(merged) },
  });
  invalidateCacheTags(CACHE_TAGS.CONTENT, CACHE_TAGS.SETTINGS);
  safeRevalidatePath("/", "layout");
  return merged;
}

export async function resetSiteContent() {
  await prisma.storeSetting.delete({ where: { key: SETTING_KEY } }).catch(() => null);
  invalidateCacheTags(CACHE_TAGS.CONTENT, CACHE_TAGS.SETTINGS);
  safeRevalidatePath("/", "layout");
  return mergeSiteContent(null);
}

export function themeStyleFor(content) {
  const presetKey = content?.theme?.preset || "brass";
  const preset = THEME_PRESETS[presetKey] || THEME_PRESETS.brass;
  const fontKey = content?.theme?.fontPreset || "inter";
  const font = FONT_PRESETS[fontKey] || FONT_PRESETS.inter;
  return {
    "--bg": preset.bg,
    "--surface": preset.surface,
    "--brass": preset.brass,
    "--brass-light": preset.brassLight,
    "--brass-dark": preset.brassDark,
    "--steel": preset.steel,
    "--font-display": font.display,
    "--font-body": font.body,
    "--heading-weight": font.headingWeight,
    "--heading-tracking": font.headingTracking,
  };
}

export { DEFAULT_SITE_CONTENT, FONT_PRESETS, THEME_PRESETS };

import "server-only";
import { prisma } from "./prisma";
import { DEFAULT_SITE_CONTENT, THEME_PRESETS, mergeSiteContent } from "./site-content-defaults";

const SETTING_KEY = "siteContent";

export async function getSiteContent() {
  try {
    const row = await prisma.storeSetting.findUnique({ where: { key: SETTING_KEY } });
    if (!row?.value) return mergeSiteContent(null);
    return mergeSiteContent(JSON.parse(row.value));
  } catch {
    return mergeSiteContent(null);
  }
}

export async function saveSiteContent(input) {
  const merged = mergeSiteContent(input);
  await prisma.storeSetting.upsert({
    where: { key: SETTING_KEY },
    update: { value: JSON.stringify(merged) },
    create: { key: SETTING_KEY, value: JSON.stringify(merged) },
  });
  return merged;
}

export async function resetSiteContent() {
  await prisma.storeSetting.delete({ where: { key: SETTING_KEY } }).catch(() => null);
  return mergeSiteContent(null);
}

export function themeStyleFor(content) {
  const presetKey = content?.theme?.preset || "brass";
  const preset = THEME_PRESETS[presetKey] || THEME_PRESETS.brass;
  return {
    "--bg": preset.bg,
    "--surface": preset.surface,
    "--brass": preset.brass,
    "--brass-light": preset.brassLight,
    "--brass-dark": preset.brassDark,
    "--steel": preset.steel,
  };
}

export { DEFAULT_SITE_CONTENT, THEME_PRESETS };

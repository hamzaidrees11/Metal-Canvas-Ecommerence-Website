// IndexNow protocol helper — notifies Bing, Microsoft Edge, DuckDuckGo, Yahoo,
// Yandex, Seznam & Naver instantly whenever pages or products are published/updated.
import { getCanonicalBase } from "./seo.js";

export const DEFAULT_INDEXNOW_KEY = "7f3c9e2a4b8d41e6a5c0f8b2d9e4a1c7";
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";

export function isValidIndexNowKey(raw) {
  return /^[a-zA-Z0-9-]{8,128}$/.test(String(raw || "").trim());
}

export function getIndexNowConfig(env = process.env) {
  const baseUrl = getCanonicalBase(env).replace(/\/$/, "");
  let host = "www.metalcanvas.me";
  try {
    host = new URL(baseUrl).host;
  } catch {}

  const envKey = String(env?.INDEXNOW_KEY || "").trim();
  const useEnvKey = isValidIndexNowKey(envKey);
  const key = useEnvKey ? envKey : DEFAULT_INDEXNOW_KEY;
  // Standard root key file when using default key; dynamic /indexnow-key.txt when custom env key is set
  const keyLocation = useEnvKey ? `${baseUrl}/indexnow-key.txt` : `${baseUrl}/${DEFAULT_INDEXNOW_KEY}.txt`;

  return {
    key,
    host,
    baseUrl,
    keyLocation,
    endpoint: INDEXNOW_ENDPOINT,
  };
}

/**
 * Normalizes paths or absolute URLs into deduplicated canonical same-host URLs
 * matching the official IndexNow JSON submission schema.
 */
export function buildIndexNowPayload(urls = [], env = process.env) {
  const cfg = getIndexNowConfig(env);
  const unique = new Set();

  for (const raw of Array.isArray(urls) ? urls : []) {
    const s = String(raw || "").trim();
    if (!s) continue;
    try {
      const resolved = s.startsWith("http://") || s.startsWith("https://")
        ? new URL(s)
        : new URL(s.startsWith("/") ? s : `/${s}`, cfg.baseUrl);
      if (resolved.host.toLowerCase() !== cfg.host.toLowerCase()) continue;
      if (resolved.protocol !== "https:" && resolved.protocol !== "http:") continue;
      unique.add(resolved.toString());
    } catch {}
  }

  return {
    host: cfg.host,
    key: cfg.key,
    keyLocation: cfg.keyLocation,
    urlList: [...unique].slice(0, 10_000),
  };
}

/** Submits a batch of URLs to IndexNow (Bing, DuckDuckGo, Yahoo, Yandex, Naver, Seznam). */
export async function submitUrlsToIndexNow(urls = [], env = process.env, fetchImpl = globalThis.fetch) {
  const cfg = getIndexNowConfig(env);
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cfg.host)) {
    return {
      ok: false,
      skipped: true,
      status: 0,
      submittedCount: 0,
      host: cfg.host,
      keyLocation: cfg.keyLocation,
      error: "Skipped IndexNow ping on localhost.",
    };
  }

  const payload = buildIndexNowPayload(urls, env);
  if (payload.urlList.length === 0) {
    return {
      ok: false,
      status: 400,
      submittedCount: 0,
      host: cfg.host,
      keyLocation: cfg.keyLocation,
      error: "No valid URLs to submit.",
    };
  }

  try {
    const res = await fetchImpl(cfg.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
    });
    // IndexNow returns 200 OK or 202 Accepted on success
    const ok = res.status === 200 || res.status === 202;
    const bodyText = ok ? "" : await res.text().catch(() => "");
    return {
      ok,
      status: res.status,
      submittedCount: payload.urlList.length,
      host: cfg.host,
      keyLocation: cfg.keyLocation,
      urls: payload.urlList,
      ...(ok ? {} : { error: bodyText.slice(0, 240) || `IndexNow returned HTTP ${res.status}` }),
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      submittedCount: 0,
      host: cfg.host,
      keyLocation: cfg.keyLocation,
      error: err?.message || "Network error contacting IndexNow.",
    };
  }
}

/** Fire-and-forget helper safe to call after product/content mutations without delaying API responses. */
export function notifyIndexNowSafe(urls = [], env = process.env) {
  if (env?.NODE_ENV !== "production") return;
  submitUrlsToIndexNow(urls, env).catch(() => null);
}

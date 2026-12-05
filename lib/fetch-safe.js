// Timeout-safe, offline-aware fetch wrapper + client Idempotency-Key generator.
// Guarantees spinners never hang forever on slow/dropped 3G/4G connections.

export function makeIdempotencyKey(prefix = "mc") {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function fetchJson(url, options = {}, { timeoutMs = 20_000 } = {}) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return {
      ok: false,
      status: 0,
      data: {},
      error: "You appear to be offline. Please check your internet connection and try again.",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        ...(options.body && typeof options.body === "string" ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
      },
    });
    let data = {};
    try {
      data = await res.json();
    } catch {}
    return {
      ok: res.ok,
      status: res.status,
      data,
      error: res.ok ? "" : data.error || `Request failed (HTTP ${res.status}). Please try again.`,
    };
  } catch (err) {
    if (err?.name === "AbortError") {
      return {
        ok: false,
        status: 408,
        data: {},
        error: "Connection timed out on a slow network. Please try again — duplicate charges are automatically prevented.",
      };
    }
    return {
      ok: false,
      status: 0,
      data: {},
      error: "Network error — could not reach the server. Please check your connection and try again.",
    };
  } finally {
    clearTimeout(timer);
  }
}

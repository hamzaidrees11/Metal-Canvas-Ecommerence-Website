// Pure sliding-window in-memory rate limiter (unit-testable & shared by server APIs).
const globalStore = globalThis;
const buckets = globalStore.__mcRateBuckets ?? new Map();
globalStore.__mcRateBuckets = buckets;

export function getClientIp(request) {
  const fwd = request?.headers?.get?.("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return request?.headers?.get?.("x-real-ip") || "local";
}

export function checkRateLimit(key, { limit = 20, windowMs = 60_000 } = {}) {
  const now = Date.now();
  const cutoff = now - windowMs;
  const list = (buckets.get(key) || []).filter((ts) => ts > cutoff);

  if (list.length >= limit) {
    const oldest = list[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, list);
    return { allowed: false, retryAfterSeconds };
  }

  list.push(now);
  buckets.set(key, list);

  if (buckets.size > 5000) {
    for (const [k, v] of buckets.entries()) {
      const fresh = v.filter((ts) => ts > cutoff);
      if (fresh.length === 0) buckets.delete(k);
      else buckets.set(k, fresh);
    }
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export function resetRateLimitKey(key) {
  buckets.delete(key);
}

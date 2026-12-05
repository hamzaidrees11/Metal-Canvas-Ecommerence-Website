// Shared PostgreSQL / Neon connection URL helper (pure, zero dependencies).
// - App runtime uses pooled DATABASE_URL (-pooler) for high concurrency.
// - Prisma migrations & release scripts MUST use the direct (non-pooled) endpoint,
//   because Neon PgBouncer (-pooler) does not support pg_advisory_lock (Prisma P1002).

export function normalizePgUrl(rawUrl) {
  if (!rawUrl) return "";
  let url = String(rawUrl).replace(/^postgres:\/\//, "postgresql://").trim();
  const isLocal = url.includes("localhost") || url.includes("127.0.0.1");
  if (!isLocal && !url.includes("sslmode=")) {
    const sep = url.includes("?") ? "&" : "?";
    url = `${url}${sep}sslmode=require&sslaccept=accept_invalid_certs`;
  }
  return url;
}

export function resolveDirectMigrationUrl(env = process.env) {
  const explicit = String(env.DATABASE_URL_UNPOOLED || "").trim();
  const raw = explicit || String(env.DATABASE_URL || "").trim();
  if (!raw) return undefined;
  let url = normalizePgUrl(raw);
  // Automatically strip Neon's -pooler suffix when DATABASE_URL_UNPOOLED is not separately set
  url = url.replace(/-pooler(\.[^@/?#]*\.neon\.tech)/i, "$1");
  return url;
}

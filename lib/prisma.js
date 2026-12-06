import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";

// Re-use a single client and pool across hot reloads and requests.
const globalForPrisma = globalThis;

export function createPgPool(connectionString = process.env.DATABASE_URL) {
  const url = (connectionString || "postgresql://postgres:postgres@localhost:5432/metalcanvas")
    .replace(/^postgres:\/\//, "postgresql://")
    .trim();
  const isLocal = url.includes("localhost") || url.includes("127.0.0.1");
  const useSsl = process.env.DATABASE_SSL === "true" || (process.env.DATABASE_SSL !== "false" && !isLocal);
  const parsedMax = parseInt(process.env.DATABASE_POOL_MAX || "", 10);
  const max = Number.isFinite(parsedMax) ? Math.max(2, Math.min(20, parsedMax)) : 10;

  const pool = new pg.Pool({
    connectionString: url,
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });

  // Prevent unhandled pool errors (e.g. Heroku/Neon Postgres idle socket resets) from crashing the dyno.
  pool.on("error", (err) => {
    console.error("[pg pool idle client error]", err?.message || err);
  });

  return pool;
}

function createClient() {
  const pool = createPgPool();
  const adapter = new PrismaPg(pool);
  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.__prisma ?? createClient();
globalForPrisma.__prisma = prisma;

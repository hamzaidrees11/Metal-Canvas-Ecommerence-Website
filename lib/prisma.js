import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";

// Re-use a single client and pool across hot reloads in development.
const globalForPrisma = globalThis;

export function createPgPool(connectionString = process.env.DATABASE_URL) {
  const url = connectionString || "postgresql://postgres:postgres@localhost:5432/metalcanvas";
  const isLocal = url.includes("localhost") || url.includes("127.0.0.1");
  const useSsl = process.env.DATABASE_SSL === "true" || (process.env.DATABASE_SSL !== "false" && !isLocal);

  return new pg.Pool({
    connectionString: url,
    max: 10,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });
}

function createClient() {
  const pool = createPgPool();
  const adapter = new PrismaPg(pool);
  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.__prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.__prisma = prisma;

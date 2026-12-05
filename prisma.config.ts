import dotenv from "dotenv";
import { defineConfig } from "prisma/config";

// Next.js reads .env.local ahead of .env; mirror that order for Prisma CLI
dotenv.config({ path: ".env.local" });
dotenv.config();

function buildMigrationUrl() {
  // Neon best practice: always run Prisma migrations over the DIRECT (unpooled) URL
  // to avoid PgBouncer prepared-statement / session-state errors.
  const raw = process.env["DATABASE_URL_UNPOOLED"] || process.env["DATABASE_URL"];
  if (!raw) return undefined;
  let url = raw.replace(/^postgres:\/\//, "postgresql://").trim();
  const isLocal = url.includes("localhost") || url.includes("127.0.0.1");
  if (!isLocal && !url.includes("sslmode=")) {
    const sep = url.includes("?") ? "&" : "?";
    url = `${url}${sep}sslmode=require&sslaccept=accept_invalid_certs`;
  }
  return url;
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "node prisma/seed.mjs",
  },
  datasource: {
    url: buildMigrationUrl(),
  },
});

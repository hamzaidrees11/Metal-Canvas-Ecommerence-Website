import dotenv from "dotenv";
import { defineConfig } from "prisma/config";
import { resolveDirectMigrationUrl } from "./lib/db-url.js";

// Next.js reads .env.local ahead of .env; mirror that order for Prisma CLI
dotenv.config({ path: ".env.local" });
dotenv.config();

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "node prisma/seed.mjs",
  },
  datasource: {
    url: resolveDirectMigrationUrl(process.env),
  },
});

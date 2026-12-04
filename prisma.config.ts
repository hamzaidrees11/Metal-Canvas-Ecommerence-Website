import "dotenv/config";
import { defineConfig } from "prisma/config";

function buildDatasourceUrl() {
  const raw = process.env["DATABASE_URL"];
  if (!raw) return undefined;
  // Normalise Heroku's postgres:// URL and ensure SSL for non-local Postgres hosts
  let url = raw.replace(/^postgres:\/\//, "postgresql://");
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
    url: buildDatasourceUrl(),
  },
});

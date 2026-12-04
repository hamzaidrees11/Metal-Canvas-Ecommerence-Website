// Azure App Service startup helper:
// 1. Ensures persistent folders exist for SQLite DB & uploads.
// 2. Runs pending Prisma migrations.
// 3. Seeds starter catalog & admin user ONCE if the database is empty.
// 4. Starts the Next.js production server on process.env.PORT (default 3000).
import "dotenv/config";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { execSync, spawn } from "node:child_process";
import pkg from "@prisma/client";
const { PrismaClient } = pkg;
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

const dbUrl = process.env.DATABASE_URL || "file:./dev.db";
if (dbUrl.startsWith("file:")) {
  const dbPath = dbUrl.slice(5);
  mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
}
if (process.env.UPLOAD_DIR) {
  mkdirSync(process.env.UPLOAD_DIR, { recursive: true });
}

execSync("npx prisma migrate deploy", { stdio: "inherit" });

const prisma = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: dbUrl }) });
const count = await prisma.category.count();
await prisma.$disconnect();

if (count === 0) {
  console.log("Empty database detected — seeding initial Metal Canvas catalog and admin...");
  execSync("node prisma/seed.mjs", { stdio: "inherit" });
}

const port = process.env.PORT || "3000";
const child = spawn("npx", ["next", "start", "-H", "0.0.0.0", "-p", port], { stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 0));

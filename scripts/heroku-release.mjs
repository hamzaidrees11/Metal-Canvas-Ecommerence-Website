// Heroku Release Phase script (runs automatically before each dyno boot):
// 1. Applies pending PostgreSQL Prisma migrations.
// 2. Seeds the initial Metal Canvas categories, products, coupons & settings ONCE if the database is empty.
// 3. Always syncs ADMIN_EMAIL & ADMIN_PASSWORD from Config Vars (trimmed) so admin login never breaks.
import { execSync } from "node:child_process";
import pkg from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import bcrypt from "bcryptjs";

try {
  await import("dotenv/config");
} catch {}

const { PrismaClient } = pkg;

if (!process.env.DATABASE_URL) {
  console.error("ERROR: DATABASE_URL is not set. Attach the Heroku Postgres add-on first.");
  process.exit(1);
}

console.log("[release] Running Prisma PostgreSQL migrations...");
execSync("npx --no-install prisma migrate deploy", { stdio: "inherit" });

const url = process.env.DATABASE_URL;
const isLocal = url.includes("localhost") || url.includes("127.0.0.1");
const useSsl = process.env.DATABASE_SSL === "true" || (process.env.DATABASE_SSL !== "false" && !isLocal);

const pool = new pg.Pool({
  connectionString: url,
  ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
});
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

try {
  const count = await prisma.category.count();
  if (count === 0) {
    console.log("[release] Empty database detected — seeding initial Metal Canvas catalog & admin...");
    execSync("node prisma/seed.mjs", { stdio: "inherit" });
  } else {
    console.log(`[release] Database already seeded (${count} categories found).`);
  }

  // Always ensure the configured admin account matches Heroku Config Vars (trimmed safely)
  const adminEmail = (process.env.ADMIN_EMAIL || "admin@metalcanvas.pk").trim().toLowerCase();
  const adminPass = (process.env.ADMIN_PASSWORD || "admin123").trim();
  if (adminEmail && adminPass) {
    const hash = await bcrypt.hash(adminPass, 10);
    await prisma.user.upsert({
      where: { email: adminEmail },
      update: { role: "ADMIN", password: hash },
      create: { name: "Metal Canvas Admin", email: adminEmail, password: hash, role: "ADMIN" },
    });
    console.log(`[release] Admin account synced: ${adminEmail}`);
  }
} finally {
  await prisma.$disconnect();
  await pool.end();
}

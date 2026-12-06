// Release Phase script (runs automatically on Heroku before each dyno boot & works with Neon):
// 1. Wakes Neon compute & clears any orphaned PgBouncer advisory lock (72707369) from prior deploys.
// 2. Applies pending PostgreSQL Prisma migrations over Neon's direct URL (with single-release advisory lock bypass).
// 3. Seeds base categories (Ready Made & Custom + sub-categories) ONCE if DB is empty.
// 4. Always syncs ADMIN_EMAIL & ADMIN_PASSWORD from Config Vars (trimmed) so admin login never breaks.
import { execSync } from "node:child_process";
import dotenv from "dotenv";
import pkg from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { resolveDirectMigrationUrl } from "../lib/db-url.js";
import { syncAdminAccount } from "../lib/admin-sync-core.js";

dotenv.config({ path: ".env.local" });
dotenv.config();

const { PrismaClient } = pkg;

const url = resolveDirectMigrationUrl(process.env);
if (!url) {
  console.error("ERROR: DATABASE_URL is not set. Configure your Neon or Postgres DATABASE_URL first.");
  process.exit(1);
}

const isLocal = url.includes("localhost") || url.includes("127.0.0.1");
const useSsl = process.env.DATABASE_SSL === "true" || (process.env.DATABASE_SSL !== "false" && !isLocal);

const pool = new pg.Pool({
  connectionString: url,
  connectionTimeoutMillis: 15_000,
  ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
});

// Step 1: Wake Neon compute & clear any orphaned Prisma advisory lock left by an earlier pooled session
try {
  await pool.query("SELECT 1");
  await pool
    .query(
      `SELECT pg_terminate_backend(pid)
       FROM pg_locks
       WHERE locktype = 'advisory' AND objid = 72707369 AND pid <> pg_backend_pid()`
    )
    .catch(() => null);
} catch (err) {
  console.warn("[release] DB warmup notice:", err?.message || err);
}

// Step 2: Run Prisma migrations over direct URL.
// Heroku runs a single release dyno at a time, so disabling Prisma's advisory lock avoids
// Neon/PgBouncer P1002 advisory-lock timeouts cleanly (per https://pris.ly/d/migrate-advisory-locking).
console.log("[release] Running Prisma PostgreSQL migrations...");
execSync("npx --no-install prisma migrate deploy", {
  stdio: "inherit",
  env: {
    ...process.env,
    PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK: "1",
  },
});

const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

const baseTopCategories = [
  {
    name: "Ready Made",
    slug: "ready-made",
    description: "In-stock decorative metal shelves, art pieces, stands, partitions, clocks, calligraphy & metal prints.",
    image: "/images/console_stand.jpg",
    sortOrder: 1,
  },
  {
    name: "Custom",
    slug: "custom",
    description: "Made-to-order bespoke metalwork — custom dimensions, custom text, personal photos & architectural designs.",
    image: "/images/custom_craft.jpg",
    sortOrder: 2,
  },
];

const baseSubCategories = [
  {
    name: "Decorative Shelves",
    slug: "decorative-shelves",
    description: "Handcrafted steel & solid wood floating shelves, geometric wall racks, and display organisers.",
    image: "/images/metal_shelf.jpg",
    parentSlug: "ready-made",
    sortOrder: 1,
  },
  {
    name: "Stands & Tabletop Decor",
    slug: "stands-decor",
    description: "Minimalist steel console tables, indoor planter stands, and sculptural tabletop centerpieces.",
    image: "/images/tabletop_decor.jpg",
    parentSlug: "ready-made",
    sortOrder: 2,
  },
  {
    name: "Name Plates & Signage",
    slug: "name-plates",
    description: "Custom weatherproof house name plates, business logos, and office metal signage.",
    image: "/images/name_plate.jpg",
    parentSlug: "custom",
    sortOrder: 1,
  },
  {
    name: "Custom Shelves & Stands",
    slug: "custom-shelves-stands",
    description: "Bespoke shelves, console tables, and display racks built to your exact room measurements.",
    image: "/images/metal_shelf.jpg",
    parentSlug: "custom",
    sortOrder: 2,
  },
  {
    name: "Custom Partitions & Art",
    slug: "custom-partitions-art",
    description: "Floor-to-ceiling jali dividers, custom logos, Quranic calligraphy, and photo metal prints.",
    image: "/images/partition_screen.jpg",
    parentSlug: "custom",
    sortOrder: 3,
  },
];

try {
  const count = await prisma.category.count();
  if (count === 0) {
    if (process.env.SEED_DEMO_PRODUCTS === "true") {
      console.log("[release] Empty database + SEED_DEMO_PRODUCTS=true — seeding full demo catalog...");
      execSync("node prisma/seed.mjs", { stdio: "inherit" });
    } else {
      console.log("[release] Empty database — seeding base Ready Made & Custom categories...");
      const parentMap = new Map();
      for (const c of baseTopCategories) {
        const saved = await prisma.category.upsert({
          where: { slug: c.slug },
          update: { ...c, parentId: null },
          create: { ...c, parentId: null },
        });
        parentMap.set(c.slug, saved.id);
      }
      for (const { parentSlug, ...c } of baseSubCategories) {
        const parentId = parentMap.get(parentSlug) ?? null;
        await prisma.category.upsert({
          where: { slug: c.slug },
          update: { ...c, parentId },
          create: { ...c, parentId },
        });
      }
      console.log("[release] Base categories seeded (ready for your own catalog).");
    }
  } else {
    console.log(`[release] Database already initialized (${count} categories found).`);
  }

  // Always ensure the configured admin account matches Config Vars (renaming/removing old admin emails)
  const adminSync = await syncAdminAccount(prisma, process.env, { allowDefault: true });
  if (adminSync.synced) {
    console.log(
      `[release] Admin account synced (${adminSync.action}): ${adminSync.email}` +
        (adminSync.previousEmail ? ` (replaced ${adminSync.previousEmail})` : "") +
        (adminSync.deletedCount ? ` · removed ${adminSync.deletedCount} old admin(s)` : "") +
        (adminSync.demotedCount ? ` · locked/demoted ${adminSync.demotedCount} old admin(s)` : "")
    );
  }
} finally {
  await prisma.$disconnect();
  await pool.end();
}

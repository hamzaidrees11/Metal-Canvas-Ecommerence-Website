// Seeds Metal Canvas with the full 8-Category Master Taxonomy (30 sub-categories)
// and the initial 2 Ready-Made metal products with rich filter tags & hidden Roman Urdu search keywords.
// Run with: npm run db:seed
import dotenv from "dotenv";
import pkg from "@prisma/client";
const { PrismaClient } = pkg;
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import bcrypt from "bcryptjs";
import { resolveDirectMigrationUrl } from "../lib/db-url.js";
import { syncMasterTaxonomyAndLiveProducts } from "../lib/taxonomy-sync.js";

dotenv.config({ path: ".env.local" });
dotenv.config();

const url = resolveDirectMigrationUrl(process.env) || "postgresql://postgres:postgres@localhost:5432/metalcanvas";
const isLocal = url.includes("localhost") || url.includes("127.0.0.1");
const useSsl = process.env.DATABASE_SSL === "true" || (process.env.DATABASE_SSL !== "false" && !isLocal);
const pool = new pg.Pool({
  connectionString: url,
  ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
});
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

const starterProducts = [
  {
    name: "Geometric Floating Corner Wall Shelf – Heavy-Duty Black Metal & Wood",
    slug: "geometric-floating-corner-wall-shelf-heavy-duty-black-metal-wood",
    description:
      "Hand-welded 1mm mild steel corner wall shelf with warm wooden decks. Space-saving floating geometry turns empty wall corners into modern display zones for plants, books, and collectibles.",
    price: 2600,
    comparePrice: 3500,
    image: "/images/metal_shelf.jpg",
    images: JSON.stringify(["/images/metal_shelf.jpg", "/images/tabletop_decor.jpg"]),
    material: "1mm mild steel, premium powder coat + wood",
    size: "18 x 10 in",
    availability: "ready-made",
    materials: JSON.stringify(["Mild Steel (MS)", "Metal + Wood"]),
    colors: JSON.stringify(["Matte Black", "Brushed Gold", "Ivory White"]),
    placement: JSON.stringify(["Wall-Mounted"]),
    rooms: JSON.stringify(["Living Room", "Bedroom", "Home Office & Study", "Entryway", "Kitchen"]),
    sizeBucket: "Compact",
    searchKeywords: JSON.stringify([
      "corner shelf",
      "kona shelf",
      "wall stand",
      "floating shelf",
      "deewar shelf",
      "corner rack",
      "wood and metal shelf",
      "loha shelf",
      "steel shelf",
      "book holder",
    ]),
    stock: 15,
    variants: JSON.stringify([
      { label: "Matt Black", size: "18 x 10 in", finish: "Matte Black", price: 2600, comparePrice: 3500, stock: 5, availability: "ready-made" },
      { label: "Brushed Gold", size: "18 x 10 in", finish: "Brushed Gold", price: 2600, comparePrice: 3500, stock: 5, availability: "ready-made" },
      { label: "Ivory White", size: "18 x 10 in", finish: "Ivory White", price: 2600, comparePrice: 3500, stock: 5, availability: "ready-made" },
    ]),
    allowCod: true,
    customizable: false,
    featured: true,
    categorySlug: "corner-shelves",
  },
  {
    name: "Modern Asymmetrical Tubular Metal Shelving Unit – 4-Tier Freestanding Display Rack",
    slug: "modern-asymmetrical-tubular-metal-shelving-unit-4-tier-freestanding-display-rack",
    description:
      "Designer 4-tier freestanding shelving unit built from heavy-duty 1.5mm mild steel square tubing with smooth curved outer corners and U-shaped sled legs. Delivered fully welded and ready to place.",
    price: 32000,
    comparePrice: 37000,
    image: "/images/console_stand.jpg",
    images: JSON.stringify(["/images/console_stand.jpg", "/images/metal_shelf.jpg"]),
    material: "1.5mm mild steel, oven-baked powder coat",
    size: "66 x 24 in",
    availability: "ready-made",
    materials: JSON.stringify(["Mild Steel (MS)"]),
    colors: JSON.stringify(["Coral Red", "Ivory White", "Matte Black", "Olive Green"]),
    placement: JSON.stringify(["Freestanding"]),
    rooms: JSON.stringify(["Living Room", "Bedroom", "Home Office & Study", "Commercial"]),
    sizeBucket: "Large",
    searchKeywords: JSON.stringify([
      "display rack",
      "metal rack",
      "loha rack",
      "bookshelf",
      "steel shelf",
      "4 tier rack",
      "storage stand",
      "asymmetrical shelf",
      "standing shelf",
      "plant stand rack",
      "tubular metal shelf",
    ]),
    stock: 17,
    variants: JSON.stringify([
      { label: "Coral Red", size: "66 x 24 in", finish: "Coral Red", price: 32000, comparePrice: 37000, stock: 4, availability: "ready-made" },
      { label: "Ivory White", size: "66 x 24 in", finish: "Ivory White", price: 32000, comparePrice: 37000, stock: 4, availability: "ready-made" },
      { label: "Matte Black", size: "66 x 24 in", finish: "Matte Black", price: 32000, comparePrice: 37000, stock: 4, availability: "ready-made" },
      { label: "Olive Green", size: "66 x 24 in", finish: "Olive Green", price: 32000, comparePrice: 37000, stock: 5, availability: "ready-made" },
    ]),
    allowCod: false,
    customizable: false,
    featured: true,
    categorySlug: "display-racks",
  },
];

const starterCoupons = [
  { code: "WELCOME10", type: "PERCENT", value: 10, minOrder: 3000, active: true, autoApply: true, firstOrderOnly: true },
  { code: "STEEL1500", type: "FIXED", value: 1500, minOrder: 15000, active: true, autoApply: false },
  { code: "FREESHIP", type: "FREE_SHIPPING", value: 0, minOrder: 0, active: true, autoApply: false },
];

const defaultSettings = {
  storeName: "Metal Canvas",
  tagline: "Decorative shelves, art pieces & bespoke metal craft — made in Pakistan",
  phone: "+92 300 1234567",
  email: "hello@metalcanvas.pk",
  city: "Lahore, Pakistan",
  freeShippingThreshold: "10000",
  shippingFee: "250",
  easypaisaNote: "Send the total to Easypaisa account 0345 1234567 (Metal Canvas), then enter the transaction ID below.",
  bankNote: "Meezan Bank · Title: Metal Canvas · IBAN PK36 MEZN 0001 2345 6789 0123. Enter the transfer reference below.",
};

async function main() {
  const taxSync = await syncMasterTaxonomyAndLiveProducts(prisma);

  for (const { categorySlug, ...p } of starterProducts) {
    const cat = await prisma.category.findUnique({ where: { slug: categorySlug } });
    if (!cat) continue;
    await prisma.product.upsert({
      where: { slug: p.slug },
      update: {},
      create: { ...p, categoryId: cat.id },
    });
  }

  for (const coupon of starterCoupons) {
    await prisma.coupon.upsert({ where: { code: coupon.code }, update: {}, create: coupon });
  }

  for (const [key, value] of Object.entries(defaultSettings)) {
    await prisma.storeSetting.upsert({ where: { key }, update: {}, create: { key, value } });
  }

  const email = (process.env.ADMIN_EMAIL || "admin@metalcanvas.pk").trim().toLowerCase();
  const rawPassword = (process.env.ADMIN_PASSWORD || "admin123").trim();
  const password = await bcrypt.hash(rawPassword, 10);
  await prisma.user.upsert({
    where: { email },
    update: { role: "ADMIN", password },
    create: { name: "Metal Canvas Admin", email, password, role: "ADMIN" },
  });

  console.log(`Seeded ${taxSync.categoriesUpserted} master categories/sub-categories and ${starterProducts.length} starter ready-made products.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

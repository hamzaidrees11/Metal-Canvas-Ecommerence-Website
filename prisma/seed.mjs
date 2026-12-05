// Seeds Metal Canvas with 2 top-level categories (Ready Made & Custom),
// sub-categories under Ready Made (Decorative Shelves, Stands & Tabletop Decor, Art Pieces & Sculptures, etc.),
// rich products with variants & galleries, starter reviews, coupons, settings, and admin account.
// Run with: npm run db:seed
import dotenv from "dotenv";
import pkg from "@prisma/client";
const { PrismaClient } = pkg;
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import bcrypt from "bcryptjs";
import { resolveDirectMigrationUrl } from "../lib/db-url.js";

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

const topCategories = [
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

const subCategories = [
  // Sub-categories under Ready Made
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
    name: "Art Pieces & Sculptures",
    slug: "wall-sculptures",
    description: "Dimensional metal sculptures, statement wall decor, and handcrafted accent pieces.",
    image: "/images/tree_of_life.jpg",
    parentSlug: "ready-made",
    sortOrder: 3,
  },
  {
    name: "Screens & Partitions",
    slug: "partitions-screens",
    description: "Laser-cut geometric jali panels, room dividers, and architectural privacy screens.",
    image: "/images/partition_screen.jpg",
    parentSlug: "ready-made",
    sortOrder: 4,
  },
  {
    name: "Islamic Art",
    slug: "islamic-art",
    description: "Thuluth calligraphy and mosque-inspired geometric patterns cut in heavy-gauge steel.",
    image: "/images/calligraphy_gold.jpg",
    parentSlug: "ready-made",
    sortOrder: 5,
  },
  {
    name: "Metal Prints",
    slug: "metal-prints",
    description: "HD photographs and artwork infused directly onto high-gloss aluminium.",
    image: "/images/metal_print_k2.jpg",
    parentSlug: "ready-made",
    sortOrder: 6,
  },
  {
    name: "Clocks",
    slug: "clocks",
    description: "Functional laser-cut metal wall clocks with silent sweep movements.",
    image: "/images/metal_clock.jpg",
    parentSlug: "ready-made",
    sortOrder: 7,
  },
  // Sub-categories under Custom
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

const products = [
  {
    name: "Hexa Geometric Wall Shelf — Steel & Walnut",
    slug: "hexa-geometric-wall-shelf",
    description:
      "Hand-welded 16-gauge matte-black steel frame paired with kiln-dried solid walnut ledges. Perfect for displaying ceramics, books, and trailing plants in living rooms, bedrooms, or offices. Concealed wall-mounting brackets included.",
    price: 11500,
    comparePrice: 13500,
    image: "/images/metal_shelf.jpg",
    images: JSON.stringify(["/images/console_stand.jpg", "/images/custom_craft.jpg"]),
    material: "Powder-coated steel + solid walnut wood",
    size: "36 x 24 x 7 in",
    stock: 22,
    variants: JSON.stringify([
      { label: "24 × 18 in · Matte Black + Walnut", size: "24 x 18 x 7 in", finish: "Matte Black + Walnut", price: 8900, comparePrice: 10500, stock: 10 },
      { label: "36 × 24 in · Matte Black + Walnut", size: "36 x 24 x 7 in", finish: "Matte Black + Walnut", price: 11500, comparePrice: 13500, stock: 8 },
      { label: "36 × 24 in · Brushed Gold + Walnut", size: "36 x 24 x 7 in", finish: "Brushed Gold + Walnut", price: 12900, comparePrice: 14900, stock: 4 },
    ]),
    customizable: true,
    customPrompt: "Need custom shelf width, extra tiers, or a different wood stain? Enter your dimensions or notes below.",
    featured: true,
    category: "decorative-shelves",
  },
  {
    name: "Archway Floating Display Shelf (Set of 2)",
    slug: "archway-floating-shelf-set",
    description:
      "A matched pair of arched steel floating shelves crafted with slim 1.8mm laser-cut frames and warm timber decks. Holds up to 12 kg per shelf — ideal for entryway keys, framed photos, coffee bars, and kitchen styling.",
    price: 7800,
    comparePrice: 9200,
    image: "/images/metal_shelf.jpg",
    images: JSON.stringify(["/images/tabletop_decor.jpg"]),
    material: "1.8mm steel, oven-baked matte black + wood",
    size: "24 x 10 x 6 in (each)",
    stock: 28,
    variants: JSON.stringify([
      { label: "Set of 2 · Matte Black", size: "24 x 10 x 6 in", finish: "Matte Black", price: 7800, comparePrice: 9200, stock: 16 },
      { label: "Set of 2 · Antique Brass", size: "24 x 10 x 6 in", finish: "Antique Brass", price: 8600, comparePrice: 9900, stock: 12 },
    ]),
    customizable: false,
    featured: false,
    category: "decorative-shelves",
  },
  {
    name: "Brass & Forged Steel Tabletop Sculpture Set",
    slug: "brass-steel-tabletop-sculpture",
    description:
      "Hand-shaped sculptural centerpiece combining forged matte-black steel curves with brushed brass accents. Weighted base with felt underside to protect marble and wooden consoles, dining tables, and office desks.",
    price: 6800,
    comparePrice: 8000,
    image: "/images/tabletop_decor.jpg",
    images: JSON.stringify(["/images/custom_craft.jpg"]),
    material: "Hand-forged steel & brushed brass",
    size: "14 x 11 in",
    stock: 19,
    variants: JSON.stringify([
      { label: "Single Centerpiece · Black & Brass", size: "14 x 11 in", finish: "Matte Black & Brass", price: 6800, comparePrice: 8000, stock: 12 },
      { label: "Trio Accent Set · Black & Brass", size: "8 / 11 / 14 in", finish: "Matte Black & Brass", price: 12400, comparePrice: 14500, stock: 7 },
    ]),
    customizable: false,
    featured: true,
    category: "stands-decor",
  },
  {
    name: "Minimalist Tiered Steel Planter & Console Stand",
    slug: "tiered-steel-planter-stand",
    description:
      "Architectural indoor plant and decor stand welded from square-tube steel and finished in rust-proof matte black with brushed brass collars. Elevates planters, lamps, and art pieces without cluttering your floor space.",
    price: 13500,
    comparePrice: 15500,
    image: "/images/console_stand.jpg",
    images: JSON.stringify(["/images/metal_shelf.jpg"]),
    material: "Heavy-duty powder-coated steel + brass detail",
    size: "32 x 12 x 34 in",
    stock: 16,
    variants: JSON.stringify([
      { label: "3-Tier Planter Stand · Matte Black", size: "28 x 12 x 34 in", finish: "Matte Black", price: 11200, stock: 8 },
      { label: "Entryway Console Stand · Black & Brass", size: "36 x 12 x 32 in", finish: "Matte Black & Brass", price: 13500, comparePrice: 15500, stock: 8 },
    ]),
    customizable: true,
    customPrompt: "Want exact console length/height to fit your corridor or corner? Specify dimensions below.",
    featured: true,
    category: "stands-decor",
  },
  {
    name: "Mughal Geometric Jali Room Partition",
    slug: "mughal-jali-room-partition",
    description:
      "Free-standing or floor-to-ceiling laser-cut steel privacy screen featuring classic geometric latticework. Divides lounges, dining areas, offices, and reception spaces while letting natural light and patterned shadows flow through.",
    price: 28500,
    comparePrice: 32000,
    image: "/images/partition_screen.jpg",
    images: JSON.stringify(["/images/islamic_geometric.jpg", "/images/custom_craft.jpg"]),
    material: "2mm laser-cut mild steel in heavy frame",
    size: "72 x 36 in (single panel)",
    stock: 9,
    variants: JSON.stringify([
      { label: "Single Panel (6 × 3 ft) · Matte Black", size: "72 x 36 in", finish: "Matte Black", price: 28500, comparePrice: 32000, stock: 5 },
      { label: "Double Folding Screen (6 × 6 ft) · Black & Brass", size: "72 x 72 in", finish: "Matte Black & Brass", price: 54000, stock: 4 },
    ]),
    customizable: true,
    customPrompt: "Enter custom floor-to-ceiling height/width or upload your room photo for a tailored partition design.",
    featured: true,
    category: "partitions-screens",
  },
  {
    name: "Bismillah Calligraphy — Gold Frame",
    slug: "bismillah-calligraphy-gold",
    description:
      "Thuluth-style Bismillah hand-traced by our calligrapher and laser cut from 2mm steel, finished in brushed gold. Mounted with 1-inch stand-offs so it floats off the wall and casts a soft shadow. Arrives with a hidden mounting kit.",
    price: 12500,
    comparePrice: 14500,
    image: "/images/calligraphy_gold.jpg",
    images: JSON.stringify(["/images/islamic_geometric.jpg", "/images/hero_metal_art.jpg"]),
    material: "2mm steel, brushed gold finish",
    size: "30 x 30 in",
    stock: 28,
    variants: JSON.stringify([
      { label: "24 × 24 in · Brushed Gold", size: "24 x 24 in", finish: "Brushed Gold", price: 9800, comparePrice: 11500, stock: 8 },
      { label: "30 × 30 in · Brushed Gold", size: "30 x 30 in", finish: "Brushed Gold", price: 12500, comparePrice: 14500, stock: 14 },
      { label: "36 × 36 in · Matte Black", size: "36 x 36 in", finish: "Matte Black", price: 15900, comparePrice: 18500, stock: 6 },
    ]),
    customizable: false,
    featured: true,
    category: "islamic-art",
  },
  {
    name: "Noor Geometric Mandala",
    slug: "noor-geometric-mandala",
    description:
      "An eight-pointed star mandala inspired by the tile work of Wazir Khan Mosque. Precision cut and powder coated in matte black, it adds calm symmetry to any lounge or entrance.",
    price: 8900,
    image: "/images/islamic_geometric.jpg",
    images: JSON.stringify(["/images/calligraphy_gold.jpg"]),
    material: "1.5mm mild steel, matte black powder coat",
    size: "28 in diameter",
    stock: 39,
    variants: JSON.stringify([
      { label: "24 in · Matte Black", size: "24 in diameter", finish: "Matte Black", price: 7500, stock: 12 },
      { label: "28 in · Matte Black", size: "28 in diameter", finish: "Matte Black", price: 8900, stock: 20 },
      { label: "36 in · Antique Brass", size: "36 in diameter", finish: "Antique Brass", price: 13200, stock: 7 },
    ]),
    customizable: false,
    featured: false,
    category: "islamic-art",
  },
  {
    name: "K2 at First Light — Metal Print",
    slug: "k2-first-light-metal-print",
    description:
      "The Savage Mountain glowing at sunrise, infused into high-gloss aluminium with dye-sublimation for rich colour and depth. Waterproof, scratch-resistant and ready to hang with a floating back mount. You may also upload your own high-resolution photo for a custom HD aluminium print.",
    price: 9500,
    comparePrice: 11000,
    image: "/images/metal_print_k2.jpg",
    images: JSON.stringify(["/images/hero_metal_art.jpg"]),
    material: "1.2mm HD aluminium, gloss finish",
    size: "24 x 24 in",
    stock: 49,
    variants: JSON.stringify([
      { label: "18 × 18 in · Gloss Aluminium", size: "18 x 18 in", finish: "Gloss Aluminium", price: 6900, comparePrice: 8000, stock: 15 },
      { label: "24 × 24 in · Gloss Aluminium", size: "24 x 24 in", finish: "Gloss Aluminium", price: 9500, comparePrice: 11000, stock: 25 },
      { label: "36 × 24 in · Matte Aluminium", size: "36 x 24 in", finish: "Matte Aluminium", price: 14500, comparePrice: 16500, stock: 9 },
    ]),
    customizable: true,
    customPrompt: "Optional: Upload your own photo or enter custom print instructions (leave blank for K2 at First Light).",
    featured: false,
    category: "metal-prints",
  },
  {
    name: "Karakoram Ridge Sculpture",
    slug: "karakoram-ridge-sculpture",
    description:
      "A layered statement piece of the northern ranges, built from four hand-finished steel layers in raw silver and blackened bronze tones. Our signature showpiece for large walls.",
    price: 34000,
    image: "/images/hero_metal_art.jpg",
    images: JSON.stringify(["/images/metal_print_k2.jpg", "/images/tree_of_life.jpg"]),
    material: "Layered steel, hand-patinated",
    size: "60 x 28 in",
    stock: 11,
    variants: JSON.stringify([
      { label: "48 × 22 in · Silver & Bronze", size: "48 x 22 in", finish: "Silver & Bronze", price: 27500, stock: 6 },
      { label: "60 × 28 in · Silver & Bronze", size: "60 x 28 in", finish: "Silver & Bronze", price: 34000, stock: 5 },
    ]),
    customizable: false,
    featured: true,
    category: "wall-sculptures",
  },
  {
    name: "Copper Tree of Life",
    slug: "copper-tree-of-life",
    description:
      "Roots and branches intertwined in one continuous circle — a symbol of family and growth. Finished in a hand-rubbed copper tone that warms up under evening light.",
    price: 11000,
    image: "/images/tree_of_life.jpg",
    images: JSON.stringify(["/images/flying_birds.jpg"]),
    material: "2mm steel, antique copper finish",
    size: "32 in diameter",
    stock: 30,
    variants: JSON.stringify([
      { label: "24 in · Antique Copper", size: "24 in diameter", finish: "Antique Copper", price: 8500, stock: 10 },
      { label: "32 in · Antique Copper", size: "32 in diameter", finish: "Antique Copper", price: 11000, stock: 12 },
      { label: "32 in · Matte Black", size: "32 in diameter", finish: "Matte Black", price: 10500, stock: 8 },
    ]),
    customizable: false,
    featured: false,
    category: "wall-sculptures",
  },
  {
    name: "Golden Flight — Set of 7 Birds",
    slug: "golden-flight-birds",
    description:
      "Seven individually cut birds in graduated sizes. Arrange them in a sweeping flock above a sofa, bed or stairway. Includes a paper template for easy installation.",
    price: 6500,
    comparePrice: 7500,
    image: "/images/flying_birds.jpg",
    images: JSON.stringify([]),
    material: "Steel, satin gold finish",
    size: "Largest bird 12 in",
    stock: 52,
    variants: JSON.stringify([
      { label: "Set of 7 · Satin Gold", size: "Largest bird 12 in", finish: "Satin Gold", price: 6500, comparePrice: 7500, stock: 30 },
      { label: "Set of 7 · Matte Black", size: "Largest bird 12 in", finish: "Matte Black", price: 6000, comparePrice: 7000, stock: 22 },
    ]),
    customizable: false,
    featured: false,
    category: "wall-sculptures",
  },
  {
    name: "Bel Floral Wall Clock",
    slug: "bel-floral-wall-clock",
    description:
      "A whisper-quiet sweep movement set within a hand-drawn vine pattern. Matte black frame with brushed brass hands. Uses a single AA battery.",
    price: 7200,
    image: "/images/metal_clock.jpg",
    images: JSON.stringify([]),
    material: "Mild steel, matte black; brass hands",
    size: "26 in diameter",
    stock: 32,
    variants: JSON.stringify([
      { label: "22 in · Matte Black + Brass", size: "22 in diameter", finish: "Matte Black", price: 6200, stock: 14 },
      { label: "26 in · Matte Black + Brass", size: "26 in diameter", finish: "Matte Black", price: 7200, stock: 18 },
    ]),
    customizable: false,
    featured: false,
    category: "clocks",
  },
  {
    name: "Custom House Name Plate",
    slug: "custom-house-name-plate",
    description:
      "Your family name and house number cut in weather-proof steel with raised gold lettering. Rust-protected for outdoor use. Enter your exact house number and family name below — we send a digital proof on WhatsApp before laser cutting.",
    price: 4500,
    image: "/images/name_plate.jpg",
    images: JSON.stringify(["/images/calligraphy_gold.jpg"]),
    material: "Galvanised steel, outdoor powder coat",
    size: "18 x 16 in",
    stock: 105,
    variants: JSON.stringify([
      { label: "18 × 12 in · Black & Gold", size: "18 x 12 in", finish: "Matte Black & Gold", price: 4500, stock: 50 },
      { label: "24 × 16 in · Black & Gold", size: "24 x 16 in", finish: "Matte Black & Gold", price: 6500, stock: 35 },
      { label: "24 × 16 in · Backlit LED Option", size: "24 x 16 in", finish: "Black & Gold + Warm LED", price: 9500, stock: 20 },
    ]),
    customizable: true,
    customPrompt: "Enter family name, house number, and street/block (e.g. House 14-B · The Malik Residence). Optional: upload a logo/sketch.",
    featured: true,
    category: "name-plates",
  },
  {
    name: "Custom-Sized Floating Shelf & Wall Rack",
    slug: "custom-sized-floating-shelf",
    description:
      "Order a bespoke heavy-gauge steel & solid walnut/oak shelf cut and welded to your exact wall width, depth, and tier count. Upload a sketch or photo of your wall below and we will send a digital drawing on WhatsApp before crafting.",
    price: 12500,
    image: "/images/metal_shelf.jpg",
    images: JSON.stringify(["/images/custom_craft.jpg"]),
    material: "16-gauge welded steel + walnut / oak",
    size: "Made to your measurements",
    stock: 40,
    variants: JSON.stringify([
      { label: "Up to 3 ft Wide · Matte Black + Wood", size: "Custom up to 36 in", finish: "Matte Black + Walnut", price: 12500, stock: 20 },
      { label: "3 to 5 ft Wide · Matte Black / Brass + Wood", size: "Custom 36–60 in", finish: "Matte Black / Brass + Wood", price: 18500, stock: 20 },
    ]),
    customizable: true,
    customPrompt: "Enter exact width × height × depth, number of shelves, wood colour, and upload your wall/inspiration photo.",
    featured: false,
    category: "custom-shelves-stands",
  },
];

const starterReviews = [
  {
    slug: "hexa-geometric-wall-shelf",
    name: "Zainab T.",
    city: "Gulberg, Lahore",
    rating: 5,
    comment: "The steel and walnut floating shelf feels rock-solid and completely transformed our lounge wall. Better quality than anything in furniture showrooms!",
  },
  {
    slug: "bismillah-calligraphy-gold",
    name: "Ayesha R.",
    city: "DHA, Lahore",
    rating: 5,
    comment: "The Bismillah piece is the first thing guests notice in our lounge. The gold finish is even richer in person.",
  },
  {
    slug: "custom-house-name-plate",
    name: "Bilal & Sana K.",
    city: "F-7, Islamabad",
    rating: 5,
    comment: "They sent a proof of our name plate on WhatsApp before cutting. Two monsoons later it still looks brand new.",
  },
];

const starterCoupons = [
  { code: "WELCOME10", type: "PERCENT", value: 10, minOrder: 3000, maxUses: 500, active: true, autoApply: true, firstOrderOnly: true },
  { code: "METAL500", type: "FIXED", value: 500, minOrder: 5000, maxUses: 200, active: true, autoApply: false, firstOrderOnly: false },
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
  const parentMap = new Map();
  for (const c of topCategories) {
    const saved = await prisma.category.upsert({
      where: { slug: c.slug },
      update: { ...c, parentId: null },
      create: { ...c, parentId: null },
    });
    parentMap.set(c.slug, saved.id);
  }

  for (const { parentSlug, ...c } of subCategories) {
    const parentId = parentMap.get(parentSlug) ?? null;
    await prisma.category.upsert({
      where: { slug: c.slug },
      update: { ...c, parentId },
      create: { ...c, parentId },
    });
  }

  for (const { category, ...p } of products) {
    const cat = await prisma.category.findUnique({ where: { slug: category } });
    await prisma.product.upsert({
      where: { slug: p.slug },
      update: { ...p, categoryId: cat.id },
      create: { ...p, categoryId: cat.id },
    });
  }

  if ((await prisma.review.count()) === 0) {
    for (const r of starterReviews) {
      const prod = await prisma.product.findUnique({ where: { slug: r.slug } });
      if (prod) {
        await prisma.review.create({
          data: { productId: prod.id, name: r.name, city: r.city, rating: r.rating, comment: r.comment, approved: true },
        });
      }
    }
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

  console.log(`Seeded ${topCategories.length} main categories, ${subCategories.length} sub-categories, and ${products.length} products.`);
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

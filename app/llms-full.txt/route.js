import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStoreSettings } from "@/lib/settings";
import { getCanonicalBase } from "@/lib/seo";
import { CUSTOM_FINISHES, CUSTOM_ITEM_TYPES, formatPKR, parseProductVariants } from "@/lib/store";

export const dynamic = "force-dynamic";

// GET /llms-full.txt -> Complete detailed markdown knowledge base & live product catalog for AI engines
export async function GET() {
  const base = getCanonicalBase(process.env);
  const settings = await getStoreSettings();

  let categories = [];
  let products = [];
  try {
    [categories, products] = await Promise.all([
      prisma.category.findMany({ include: { parent: true }, orderBy: [{ parentId: "asc" }, { sortOrder: "asc" }] }),
      prisma.product.findMany({
        where: { active: true },
        include: {
          category: { include: { parent: true } },
          reviews: { where: { approved: true }, select: { rating: true, comment: true, name: true, city: true } },
        },
        orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
      }),
    ]);
  } catch {}

  const sections = [
    `# ${settings.storeName} — Complete AI Knowledge Base & Live Catalog`,
    "",
    `Canonical URL: ${base}`,
    `Location: ${settings.city}`,
    `Support Email: ${settings.email}`,
    `Support Phone: ${settings.phone}`,
    "",
    "## Brand Summary",
    `${settings.storeName} is a Pakistani e-commerce store and Lahore-based bespoke metal fabrication studio specializing in ready-made and custom-made decorative steel & solid wood shelves, sculptural tabletop & wall art pieces, console & planter stands, laser-cut geometric jali room partitions, Islamic calligraphy, metal clocks, HD aluminium prints, and weatherproof outdoor house name plates.`,
    "",
    "## Key Differentiators & Ordering Experience",
    "- **100% Online Automated Experience:** Customers can buy ready-made designs with 1-Click Saved Card Checkout, Cash on Delivery (COD), Easypaisa, or Bank Transfer.",
    "- **Custom Design Studio (`/custom-design`):** Upload up to 3 reference photos, Pinterest ideas, or hand sketches with exact dimensions (W x H x D) and finish choice. Our Lahore workshop posts a digital CAD proof and transparent PKR quote online within 24 hours; customers review the proof, chat with craftsmen directly on the website, and approve & pay online.",
    `- **Nationwide Pakistan Shipping:** Flat ${formatPKR(settings.shippingFee)} delivery across Pakistan; FREE delivery on orders of ${formatPKR(settings.freeShippingThreshold)} or more. Foam-crated shipping via TCS, Leopards, PostEx, Trax, M&P, and Lahore Rider.`,
    "- **Rust-Proof Craftsmanship & Warranty:** 16-gauge / 1.5mm–2mm mild & galvanised steel, rust-inhibiting primer, oven-baked powder coating, kiln-dried solid walnut & oak timber, 1-year rust & finish warranty, plus free 48-hour transit damage replacement.",
    "",
    "## Custom Fabrication Capabilities",
    `Supported item types: ${CUSTOM_ITEM_TYPES.join("; ")}.`,
    `Available finishes & wood combos: ${CUSTOM_FINISHES.join("; ")}.`,
    `Submit a custom brief online: ${base}/custom-design`,
    "",
    "## Store Categories",
    ...(categories.length
      ? categories.map(
          (c) =>
            `- **${c.parent ? `${c.parent.name} / ` : ""}${c.name}** (${base}/shop?category=${encodeURIComponent(c.slug)}): ${c.description || "Handcrafted metalwork"}`
        )
      : ["- Ready Made & Custom Metalwork Collections"]),
    "",
    "## Live Product Catalog",
  ];

  if (products.length === 0) {
    sections.push(
      `New seasonal ready-made designs are currently being added. Customers can order any custom shelf, stand, art piece, partition, or house name plate immediately at ${base}/custom-design.`
    );
  } else {
    for (const p of products) {
      const variants = parseProductVariants(p.variants);
      const reviewCount = p.reviews.length;
      const avgRating = reviewCount
        ? (p.reviews.reduce((s, r) => s + r.rating, 0) / reviewCount).toFixed(1)
        : null;
      sections.push(`### ${p.name}`);
      sections.push(`- URL: ${base}/product/${encodeURIComponent(p.slug)}`);
      sections.push(`- Category: ${p.category?.parent ? `${p.category.parent.name} > ` : ""}${p.category?.name || "Metal Decor"}`);
      sections.push(`- Price: ${formatPKR(p.price)}${p.comparePrice ? ` (Compare at ${formatPKR(p.comparePrice)})` : ""}`);
      sections.push(`- Material: ${p.material} | Standard Size: ${p.size}`);
      sections.push(`- Availability: ${p.stock > 0 ? `In Stock (${p.stock} units)` : "Currently Sold Out (Back-in-Stock email alerts available)"}`);
      if (p.customizable) sections.push(`- Personalization: Customizable text / logo upload supported on product page`);
      if (avgRating) sections.push(`- Customer Rating: ${avgRating} / 5 (${reviewCount} verified reviews)`);
      if (variants.length > 0) {
        sections.push(
          `- Variants: ${variants.map((v) => `${v.label} (${formatPKR(v.price)}, ${v.stock > 0 ? "In stock" : "Sold out"})`).join(" | ")}`
        );
      }
      sections.push(`- Description: ${p.description}`);
      sections.push("");
    }
  }

  sections.push(
    "",
    "## Frequently Asked Questions",
    "- **Can I order custom-sized metal shelves, stands, partitions, or art?** Yes — submit dimensions and reference photos at /custom-design and receive a free online quote and digital proof within 24 hours.",
    "- **How much weight do steel & wood floating shelves hold?** Our 16-gauge welded steel shelves comfortably hold 10–15 kg when mounted into brick or concrete with the included heavy-duty anchors.",
    "- **Will the steel rust in humid cities like Karachi or outdoors?** No — indoor pieces use rust-inhibiting primer and oven-baked powder coating, and outdoor name plates use galvanised steel with a 1-year finish warranty.",
    `- **What are delivery charges and payment options?** Flat ${formatPKR(settings.shippingFee)} nationwide, FREE over ${formatPKR(settings.freeShippingThreshold)}. Payments accepted: 1-Click Credit/Debit Card, Cash on Delivery (COD), Easypaisa, and Bank Transfer.`,
    `- **How do I track an order or custom request?** Enter your MC-... Order # or CR-... Custom Request # at ${base}/track.`
  );

  return new NextResponse(sections.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=300",
    },
  });
}

import { prisma } from "@/lib/prisma";
import { absoluteMediaUrl, getCanonicalBase } from "@/lib/seo";
import { parseProductImages } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function sitemap() {
  const base = getCanonicalBase(process.env);
  const now = new Date();

  const staticRoutes = [
    {
      url: `${base}/`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1.0,
      images: [absoluteMediaUrl("/images/metal_shelf.jpg", base)],
    },
    { url: `${base}/shop`, lastModified: now, changeFrequency: "daily", priority: 0.95 },
    { url: `${base}/shop?availability=ready-made`, lastModified: now, changeFrequency: "daily", priority: 0.92 },
    {
      url: `${base}/custom-design`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.95,
      images: [absoluteMediaUrl("/images/custom_craft.jpg", base)],
    },
    { url: `${base}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.85 },
    { url: `${base}/faq`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/contact`, lastModified: now, changeFrequency: "monthly", priority: 0.75 },
    { url: `${base}/track`, lastModified: now, changeFrequency: "weekly", priority: 0.65 },
    { url: `${base}/llms.txt`, lastModified: now, changeFrequency: "daily", priority: 0.6 },
    { url: `${base}/llms-full.txt`, lastModified: now, changeFrequency: "daily", priority: 0.5 },
    { url: `${base}/policies/shipping`, lastModified: now, changeFrequency: "monthly", priority: 0.45 },
    { url: `${base}/policies/returns`, lastModified: now, changeFrequency: "monthly", priority: 0.45 },
    { url: `${base}/policies/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.35 },
    { url: `${base}/policies/terms`, lastModified: now, changeFrequency: "yearly", priority: 0.35 },
  ];

  try {
    const products = await prisma.product.findMany({
      where: { active: true },
      select: { slug: true, image: true, images: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    });

    const productRoutes = products.map((p) => {
      const imgs = parseProductImages(p)
        .slice(0, 5)
        .map((u) => absoluteMediaUrl(u, base));
      return {
        url: `${base}/product/${encodeURIComponent(p.slug)}`,
        lastModified: p.updatedAt || now,
        changeFrequency: "daily",
        priority: 0.9,
        ...(imgs.length > 0 ? { images: imgs } : {}),
      };
    });

    return [...staticRoutes, ...productRoutes];
  } catch {
    return staticRoutes;
  }
}

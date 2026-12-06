import { prisma } from "@/lib/prisma";
import { getCanonicalBase } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default async function sitemap() {
  const base = getCanonicalBase(process.env);
  const now = new Date();

  const staticRoutes = [
    { url: `${base}/`, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${base}/shop`, lastModified: now, changeFrequency: "daily", priority: 0.95 },
    { url: `${base}/custom-design`, lastModified: now, changeFrequency: "weekly", priority: 0.95 },
    { url: `${base}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/faq`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/contact`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/track`, lastModified: now, changeFrequency: "weekly", priority: 0.65 },
    { url: `${base}/llms.txt`, lastModified: now, changeFrequency: "daily", priority: 0.6 },
    { url: `${base}/llms-full.txt`, lastModified: now, changeFrequency: "daily", priority: 0.5 },
    { url: `${base}/policies/shipping`, lastModified: now, changeFrequency: "monthly", priority: 0.45 },
    { url: `${base}/policies/returns`, lastModified: now, changeFrequency: "monthly", priority: 0.45 },
    { url: `${base}/policies/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.35 },
    { url: `${base}/policies/terms`, lastModified: now, changeFrequency: "yearly", priority: 0.35 },
  ];

  try {
    const [categories, products] = await Promise.all([
      prisma.category.findMany({
        select: {
          slug: true,
          _count: { select: { products: { where: { active: true } } } },
          children: { select: { _count: { select: { products: { where: { active: true } } } } } },
        },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.product.findMany({
        where: { active: true },
        select: { slug: true, updatedAt: true },
        orderBy: { updatedAt: "desc" },
      }),
    ]);

    const activeCategories = categories.filter((c) => {
      const own = c._count?.products ?? 0;
      const kids = (c.children || []).reduce((s, ch) => s + (ch._count?.products ?? 0), 0);
      return own + kids > 0;
    });

    const categoryRoutes = activeCategories.map((c) => ({
      url: `${base}/shop?category=${encodeURIComponent(c.slug)}`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.85,
    }));

    const productRoutes = products.map((p) => ({
      url: `${base}/product/${encodeURIComponent(p.slug)}`,
      lastModified: p.updatedAt || now,
      changeFrequency: "daily",
      priority: 0.9,
    }));

    return [...staticRoutes, ...categoryRoutes, ...productRoutes];
  } catch {
    return staticRoutes;
  }
}

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { ok, fail } from "@/lib/api";
import { submitUrlsToIndexNow } from "@/lib/indexnow";

export const dynamic = "force-dynamic";

// POST /api/admin/indexnow -> pushes all core + product URLs to IndexNow (Bing, Edge, DuckDuckGo, Yahoo, Yandex)
export async function POST() {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);

  const products = await prisma.product.findMany({
    where: { active: true },
    select: { slug: true },
    orderBy: { updatedAt: "desc" },
  });

  const paths = [
    "/",
    "/shop",
    "/shop?availability=ready-made",
    "/custom-design",
    "/about",
    "/faq",
    "/contact",
    "/track",
    "/policies/shipping",
    "/policies/returns",
    "/policies/privacy",
    "/policies/terms",
    ...products.map((p) => `/product/${encodeURIComponent(p.slug)}`),
  ];

  const result = await submitUrlsToIndexNow(paths, process.env);
  if (!result.ok) {
    return ok(
      {
        ok: false,
        status: result.status,
        submittedCount: 0,
        host: result.host,
        keyLocation: result.keyLocation,
        error: result.error || "Could not submit URLs to IndexNow.",
      },
      200
    );
  }

  return ok({
    ok: true,
    status: result.status,
    submittedCount: result.submittedCount,
    host: result.host,
    keyLocation: result.keyLocation,
    message: `Submitted ${result.submittedCount} live URLs to IndexNow (Bing, Edge, DuckDuckGo, Yahoo & Yandex) — HTTP ${result.status} ✓`,
  });
}

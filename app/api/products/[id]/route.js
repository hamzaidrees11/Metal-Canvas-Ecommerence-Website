import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { parseProductInput } from "@/lib/catalog";
import { CACHE_TAGS, invalidateCacheTags, safeRevalidatePath } from "@/lib/cache";
import { ok, fail, readJson } from "@/lib/api";
import { getStoreSettings } from "@/lib/settings";
import { sendBackInStockEmail } from "@/lib/email";
import { notifyIndexNowSafe } from "@/lib/indexnow";

async function getId(ctx) {
  const { id } = await ctx.params;
  const n = parseInt(id, 10);
  return Number.isFinite(n) ? n : null;
}

export async function GET(_request, ctx) {
  const id = await getId(ctx);
  const product = id && (await prisma.product.findUnique({ where: { id }, include: { category: { include: { parent: true } } } }));
  if (!product) return fail("Product not found.", 404);
  if (!product.active && !(await requireAdmin())) return fail("Product not found.", 404);
  return ok({ product });
}

export async function PUT(request, ctx) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const id = await getId(ctx);
  if (!id) return fail("Product not found.", 404);

  const { data, error } = parseProductInput(await readJson(request));
  if (error) return fail(error);

  try {
    const previous = await prisma.product.findUnique({ where: { id }, select: { stock: true } });
    if (!previous) return fail("Product not found.", 404);

    const product = await prisma.product.update({ where: { id }, data });

    // Automated Back-in-Stock email alerts when stock transitions from 0 -> >0
    if (previous.stock <= 0 && product.stock > 0 && product.active) {
      const waiting = await prisma.stockAlert.findMany({ where: { productId: id, notified: false } });
      if (waiting.length > 0) {
        const settings = await getStoreSettings();
        Promise.all(
          waiting.map((alert) =>
            sendBackInStockEmail(alert.email, product, alert.variantLabel, settings)
              .then(() => prisma.stockAlert.update({ where: { id: alert.id }, data: { notified: true } }))
              .catch(() => null)
          )
        ).catch(() => null);
      }
    }

    invalidateCacheTags(CACHE_TAGS.PRODUCTS, CACHE_TAGS.CATEGORIES);
    safeRevalidatePath("/");
    safeRevalidatePath("/shop");
    safeRevalidatePath(`/product/${product.slug}`);
    if (product.active) {
      notifyIndexNowSafe(["/", "/shop", "/shop?availability=ready-made", `/product/${encodeURIComponent(product.slug)}`]);
    }
    return ok({ product });
  } catch {
    return fail("Product not found.", 404);
  }
}

export async function DELETE(request, ctx) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const id = await getId(ctx);
  if (!id) return fail("Product not found.", 404);

  const existing = await prisma.product.findUnique({ where: { id }, select: { id: true, slug: true, active: true } });
  if (!existing) return fail("Product not found.", 404);

  const force = request?.nextUrl?.searchParams?.get("force") === "1";

  // Active products that appear in past orders are archived first to preserve order history,
  // unless admin explicitly requests permanent deletion (?force=1) or deletes an already-archived product.
  const used = await prisma.orderItem.count({ where: { productId: id } });
  if (used > 0 && !force && existing.active) {
    await prisma.product.update({ where: { id }, data: { active: false } });
    invalidateCacheTags(CACHE_TAGS.PRODUCTS, CACHE_TAGS.CATEGORIES);
    safeRevalidatePath("/");
    safeRevalidatePath("/shop");
    safeRevalidatePath("/admin/products");
    return ok({ archived: true, orderItemCount: used });
  }

  await prisma.$transaction(async (tx) => {
    if (used > 0) {
      await tx.orderItem.deleteMany({ where: { productId: id } });
    }
    await tx.product.delete({ where: { id } });
  });

  invalidateCacheTags(CACHE_TAGS.PRODUCTS, CACHE_TAGS.CATEGORIES, CACHE_TAGS.REVIEWS);
  safeRevalidatePath("/", "layout");
  safeRevalidatePath("/shop");
  safeRevalidatePath("/admin/products");
  safeRevalidatePath("/admin");
  return ok({ deleted: true, removedOrderItems: used });
}

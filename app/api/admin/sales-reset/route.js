import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import { CACHE_TAGS, invalidateCacheTags, safeRevalidatePath } from "@/lib/cache";

// POST /api/admin/sales-reset (admin only)
// Atomically zeroes out all past order & sales records (and resets coupon usage counts)
// with an explicit typed confirmation guard ("RESET SALES").
export async function POST(request) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);

  const body = await readJson(request);
  const confirmation = String(body.confirm || "").trim().toUpperCase();
  if (confirmation !== "RESET SALES") {
    return fail('Please type "RESET SALES" to confirm clearing all previous sales records.', 400);
  }

  const deleteArchivedProducts = body.deleteArchivedProducts === true;

  const result = await prisma.$transaction(async (tx) => {
    const redemptions = await tx.couponRedemption.deleteMany({});
    const orderItems = await tx.orderItem.deleteMany({});
    const orders = await tx.order.deleteMany({});
    await tx.coupon.updateMany({ data: { usedCount: 0 } });

    let deletedArchivedProducts = 0;
    if (deleteArchivedProducts) {
      const removed = await tx.product.deleteMany({ where: { active: false } });
      deletedArchivedProducts = removed.count;
    }

    return {
      clearedOrders: orders.count,
      clearedOrderItems: orderItems.count,
      clearedCouponRedemptions: redemptions.count,
      deletedArchivedProducts,
    };
  });

  invalidateCacheTags(CACHE_TAGS.PRODUCTS, CACHE_TAGS.CATEGORIES, CACHE_TAGS.REVIEWS);
  safeRevalidatePath("/", "layout");
  safeRevalidatePath("/shop");
  safeRevalidatePath("/admin");
  safeRevalidatePath("/admin/orders");
  safeRevalidatePath("/admin/products");
  safeRevalidatePath("/admin/coupons");
  safeRevalidatePath("/account");

  return ok({ reset: true, ...result });
}

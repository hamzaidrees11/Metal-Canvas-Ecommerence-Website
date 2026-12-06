import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import { ORDER_STATUSES, parseProductVariants } from "@/lib/store";
import { getStoreSettings } from "@/lib/settings";
import { sendOrderStatusEmail } from "@/lib/email";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache";

const PAYMENT_STATUSES = ["UNPAID", "PENDING_VERIFICATION", "PAID"];

// PATCH /api/orders/:id (admin) -> update order / payment status / courier / trackingNo
export async function PATCH(request, ctx) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const id = parseInt((await ctx.params).id, 10);
  if (!Number.isFinite(id)) return fail("Order not found.", 404);

  const { status, paymentStatus, courier, trackingNo } = await readJson(request);

  const order = await prisma.order.findUnique({ where: { id }, include: { items: true } });
  if (!order) return fail("Order not found.", 404);
  if (status && !ORDER_STATUSES.includes(status)) return fail("Invalid status.");
  if (paymentStatus && !PAYMENT_STATUSES.includes(paymentStatus)) return fail("Invalid payment status.");

  try {
    const updated = await prisma.$transaction(async (tx) => {
      // Return stock when an order is cancelled; validate & re-deduct safely if un-cancelled.
      if (status && status !== order.status && (status === "CANCELLED" || order.status === "CANCELLED")) {
        const cancelling = status === "CANCELLED";
        for (const it of order.items) {
          const prod = await tx.product.findUnique({ where: { id: it.productId } });
          if (!prod) continue;
          const variants = parseProductVariants(prod.variants);

          if (variants.length > 0 && it.variantLabel) {
            const v = variants.find((x) => x.label === it.variantLabel);
            if (v) {
              if (!cancelling && v.stock < it.quantity) {
                throw new Error(`Cannot un-cancel: only ${v.stock} left in stock for “${prod.name} (${v.label})”.`);
              }
              v.stock = cancelling ? v.stock + it.quantity : v.stock - it.quantity;
              const totalStock = variants.reduce((s, x) => s + x.stock, 0);
              await tx.product.update({
                where: { id: prod.id },
                data: { stock: totalStock, variants: JSON.stringify(variants) },
              });
              continue;
            }
          }

          if (!cancelling && prod.stock < it.quantity) {
            throw new Error(`Cannot un-cancel: only ${prod.stock} left in stock for “${prod.name}”.`);
          }
          await tx.product.update({
            where: { id: prod.id },
            data: { stock: cancelling ? { increment: it.quantity } : { decrement: it.quantity } },
          });
        }
      }

      return tx.order.update({
        where: { id },
        data: {
          ...(status ? { status } : {}),
          ...(paymentStatus ? { paymentStatus } : {}),
          ...(courier !== undefined ? { courier: String(courier || "").trim() || null } : {}),
          ...(trackingNo !== undefined ? { trackingNo: String(trackingNo || "").trim() || null } : {}),
          // Cash on delivery is paid once delivered.
          ...(status === "DELIVERED" && order.paymentMethod === "COD" ? { paymentStatus: "PAID" } : {}),
        },
        include: { items: true },
      });
    });

    if (status && status !== order.status && (status === "CANCELLED" || order.status === "CANCELLED")) {
      invalidateCacheTags(CACHE_TAGS.PRODUCTS);
    }

    if ((status && status !== order.status) || (trackingNo && trackingNo !== order.trackingNo)) {
      const settings = await getStoreSettings();
      sendOrderStatusEmail(updated, settings).catch(() => null);
    }

    return ok({ order: updated });
  } catch (e) {
    return fail(e.message || "Could not update order.", 409);
  }
}

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import { normalizePakPhone, parseProductVariants } from "@/lib/store";
import { getStoreSettings } from "@/lib/settings";
import { sendOrderCancelledEmail } from "@/lib/email";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache";

// POST /api/orders/cancel -> Customer self-cancellation for PENDING orders (auto-restocks inventory)
export async function POST(request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`cancel:${ip}`, { limit: 10, windowMs: 15 * 60_000 });
  if (!rl.allowed) return fail(`Too many requests. Try again in ${rl.retryAfterSeconds}s.`, 429);

  const [body, user] = await Promise.all([readJson(request), getCurrentUser()]);
  const orderNo = String(body.orderNo || "").trim().toUpperCase();
  const contact = String(body.contact || "").trim();
  const token = String(body.accessToken || "").trim();

  if (!orderNo) return fail("Order number is required.");

  const order = await prisma.order.findUnique({ where: { orderNo }, include: { items: true } });
  if (!order) return fail("Order not found.", 404);

  const isOwner = Boolean(user && (user.role === "ADMIN" || order.userId === user.id || order.email.toLowerCase() === user.email.toLowerCase()));
  const hasToken = Boolean(token && order.accessToken && token === order.accessToken);
  const contactMatch =
    Boolean(contact) &&
    (contact.toLowerCase() === order.email.toLowerCase() || normalizePakPhone(contact) === normalizePakPhone(order.phone));

  if (!isOwner && !hasToken && !contactMatch) {
    return fail("Verification failed. Please log in or enter the phone/email used on this order.", 403);
  }

  if (order.status !== "PENDING") {
    return fail(
      order.status === "CANCELLED"
        ? "This order is already cancelled."
        : `This order is already ${order.status.toLowerCase()} and can no longer be self-cancelled online. Please submit a request via the Contact page.`,
      409
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    for (const it of order.items) {
      const prod = await tx.product.findUnique({ where: { id: it.productId } });
      if (!prod) continue;
      const variants = parseProductVariants(prod.variants);
      if (variants.length > 0 && it.variantLabel) {
        const v = variants.find((x) => x.label === it.variantLabel);
        if (v) {
          v.stock += it.quantity;
          const totalStock = variants.reduce((s, x) => s + x.stock, 0);
          await tx.product.update({
            where: { id: prod.id },
            data: { stock: totalStock, variants: JSON.stringify(variants) },
          });
          continue;
        }
      }
      await tx.product.update({
        where: { id: prod.id },
        data: { stock: { increment: it.quantity } },
      });
    }

    return tx.order.update({
      where: { id: order.id },
      data: { status: "CANCELLED" },
      include: { items: true },
    });
  });

  invalidateCacheTags(CACHE_TAGS.PRODUCTS);

  const settings = await getStoreSettings();
  sendOrderCancelledEmail(updated, true, settings).catch(() => null);

  return ok({ order: updated });
}

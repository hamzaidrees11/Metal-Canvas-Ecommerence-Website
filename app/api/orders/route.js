import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import {
  PROVINCES,
  buildPaymentMethods,
  computeCouponDiscount,
  formatPKR,
  isValidPakPhone,
  parseProductVariants,
  shippingFor,
} from "@/lib/store";
import { getStoreSettings } from "@/lib/settings";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { sendOrderConfirmationEmail } from "@/lib/email";

function makeOrderNo() {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `MC-${ymd}-${rand}`;
}

// GET /api/orders -> current user's orders (admins may pass ?all=1)
export async function GET(request) {
  const user = await getCurrentUser();
  if (!user) return fail("Please log in.", 401);
  const all = user.role === "ADMIN" && request.nextUrl.searchParams.get("all") === "1";
  const orders = await prisma.order.findMany({
    where: all ? {} : { userId: user.id },
    include: { items: true },
    orderBy: { createdAt: "desc" },
  });
  return ok({ orders });
}

// POST /api/orders -> place an order (guest or logged in)
export async function POST(request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`order:${ip}`, { limit: 15, windowMs: 15 * 60_000 });
  if (!rl.allowed) return fail(`Too many order attempts. Please try again in ${rl.retryAfterSeconds}s.`, 429);

  const body = await readJson(request);
  const [user, settings] = await Promise.all([getCurrentUser(), getStoreSettings()]);
  const paymentMethods = buildPaymentMethods(settings);

  const c = {
    name: String(body.name || "").trim(),
    email: String(body.email || "").trim().toLowerCase(),
    phone: String(body.phone || "").trim(),
    address: String(body.address || "").trim(),
    city: String(body.city || "").trim(),
    province: String(body.province || "").trim(),
    postalCode: String(body.postalCode || "").trim() || null,
    notes: String(body.notes || "").trim() || null,
  };

  if (!c.name || !c.email || !c.phone || !c.address || !c.city || !c.province)
    return fail("Please fill in all required delivery details.");
  if (!/^\S+@\S+\.\S+$/.test(c.email)) return fail("Please enter a valid email address.");
  if (!isValidPakPhone(c.phone)) return fail("Enter a valid Pakistani mobile number, e.g. 03001234567.");
  if (!PROVINCES.includes(c.province)) return fail("Please select your province.");

  const method = paymentMethods.find((m) => m.id === body.paymentMethod);
  if (!method) return fail("Please choose a payment method.");
  const paymentRef = String(body.paymentRef || "").trim();
  if (method.needsRef && paymentRef.length < 4)
    return fail(`Please enter your ${method.label} transaction ID.`);

  const rawLines = Array.isArray(body.items) ? body.items : [];
  const lines = [];
  for (const l of rawLines) {
    const productId = parseInt(l.productId, 10);
    const quantity = Math.min(20, parseInt(l.quantity, 10));
    if (!Number.isFinite(productId) || !Number.isFinite(quantity) || quantity <= 0) continue;
    const variantLabel = l.variantLabel ? String(l.variantLabel).trim().slice(0, 120) : null;
    const customText = l.customText ? String(l.customText).trim().slice(0, 400) : null;
    const customImage =
      l.customImage && typeof l.customImage === "string" && l.customImage.startsWith("/api/uploads/")
        ? l.customImage.trim().slice(0, 200)
        : null;
    lines.push({ productId, quantity, variantLabel, customText, customImage });
  }
  if (lines.length === 0) return fail("Your cart is empty.");

  const rawCoupon = String(body.couponCode || "").trim().toUpperCase();

  try {
    const order = await prisma.$transaction(async (tx) => {
      const productIds = [...new Set(lines.map((l) => l.productId))];
      const products = await tx.product.findMany({ where: { id: { in: productIds }, active: true } });
      const byId = new Map(products.map((p) => [p.id, p]));
      if (products.length !== productIds.length) {
        throw new Error("Some items in your cart are no longer available.");
      }

      // Mutable working state per product for accurate variant & stock updates across multiple lines
      const working = new Map();
      for (const p of products) {
        working.set(p.id, {
          product: p,
          variants: parseProductVariants(p.variants),
          stock: p.stock,
        });
      }

      let subtotal = 0;
      const items = [];

      for (const line of lines) {
        const state = working.get(line.productId);
        const p = state.product;
        let unitPrice = p.price;
        let resolvedVariant = null;

        if (state.variants.length > 0 && line.variantLabel) {
          const v = state.variants.find((x) => x.label === line.variantLabel);
          if (!v) throw new Error(`Selected option “${line.variantLabel}” for “${p.name}” is no longer available.`);
          if (v.stock < line.quantity) {
            throw new Error(`Only ${v.stock} left of “${p.name} (${v.label})”. Please update your cart.`);
          }
          v.stock -= line.quantity;
          unitPrice = v.price;
          resolvedVariant = v.label;
          state.stock = state.variants.reduce((sum, x) => sum + x.stock, 0);
        } else {
          if (state.stock < line.quantity) {
            throw new Error(`Only ${state.stock} left of “${p.name}”. Please update your cart.`);
          }
          state.stock -= line.quantity;
        }

        subtotal += unitPrice * line.quantity;
        items.push({
          productId: p.id,
          name: p.name,
          image: p.image,
          price: unitPrice,
          quantity: line.quantity,
          variantLabel: resolvedVariant,
          customText: line.customText,
          customImage: line.customImage,
        });
      }

      // Persist decremented stock & variants
      for (const [productId, state] of working.entries()) {
        await tx.product.update({
          where: { id: productId },
          data: {
            stock: state.stock,
            ...(state.variants.length > 0 ? { variants: JSON.stringify(state.variants) } : {}),
          },
        });
      }

      // Validate & apply coupon if provided
      let discount = 0;
      let appliedCoupon = null;
      if (rawCoupon) {
        const coupon = await tx.coupon.findUnique({ where: { code: rawCoupon } });
        if (!coupon || !coupon.active) throw new Error("Invalid or inactive promo code.");
        if (coupon.expiresAt && coupon.expiresAt < new Date()) throw new Error("This promo code has expired.");
        if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses)
          throw new Error("This promo code has reached its usage limit.");
        if (subtotal < coupon.minOrder) {
          throw new Error(`Minimum order of ${formatPKR(coupon.minOrder)} required for code ${coupon.code}.`);
        }
        discount = computeCouponDiscount(coupon, subtotal);
        appliedCoupon = coupon.code;
        await tx.coupon.update({ where: { id: coupon.id }, data: { usedCount: { increment: 1 } } });
      }

      const discountedSubtotal = Math.max(0, subtotal - discount);
      const shipping = shippingFor(discountedSubtotal, settings.freeShippingThreshold, settings.shippingFee);
      const accessToken = crypto.randomBytes(16).toString("hex");

      return tx.order.create({
        data: {
          ...c,
          orderNo: makeOrderNo(),
          accessToken,
          userId: user?.id ?? null,
          paymentMethod: method.id,
          paymentRef: method.needsRef ? paymentRef : null,
          paymentStatus: method.needsRef ? "PENDING_VERIFICATION" : "UNPAID",
          couponCode: appliedCoupon,
          discount,
          subtotal,
          shipping,
          total: discountedSubtotal + shipping,
          items: { create: items },
        },
        include: { items: true },
      });
    });

    // Save address to logged-in user profile if they don't have one saved yet
    if (user && !user.address) {
      await prisma.user
        .update({
          where: { id: user.id },
          data: {
            phone: user.phone || c.phone,
            address: c.address,
            city: c.city,
            province: c.province,
            postalCode: c.postalCode,
          },
        })
        .catch(() => null);
    }

    // Fire-and-forget confirmation email (never blocks response)
    sendOrderConfirmationEmail(order, settings).catch(() => null);

    return ok({ orderNo: order.orderNo, accessToken: order.accessToken }, 201);
  } catch (e) {
    return fail(e.message || "Could not place your order.", 409);
  }
}

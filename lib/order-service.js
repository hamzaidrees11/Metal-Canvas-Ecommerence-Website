import "server-only";
import crypto from "node:crypto";
import { prisma } from "./prisma";
import {
  PROVINCES,
  buildPaymentMethods,
  computeCouponBenefit,
  evaluateCartCodEligibility,
  formatPKR,
  isAllowedUploadUrl,
  parseProductImages,
  parseProductVariants,
  shippingFor,
} from "./store";
import { validateCityInProvince } from "./pakistan-locations";
import { validateEmail, validateFullName, validatePakPhone, validateStreetAddress } from "./auth-validation";
import { checkFirstOrderEligibility, recordCouponRedemption } from "./coupons";
import { makeCardFingerprint, validateCardInput } from "./card-utils";
import { validateBankTransferInput } from "./payment-validation";
import { authorizeCardPayment, getPaymentGatewayStatus } from "./card-charge";
import { sendOrderConfirmationEmail } from "./email";
import { CACHE_TAGS, invalidateCacheTags } from "./cache";

export function makeOrderNo() {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `MC-${ymd}-${rand}`;
}

export function sanitizeOrderItems(rawLines) {
  const arr = Array.isArray(rawLines) ? rawLines : [];
  const lines = [];
  for (const l of arr) {
    const productId = parseInt(l.productId ?? l.id, 10);
    const quantity = Math.min(20, parseInt(l.quantity, 10));
    if (!Number.isFinite(productId) || !Number.isFinite(quantity) || quantity <= 0) continue;
    const variantLabel = l.variantLabel ? String(l.variantLabel).trim().slice(0, 120) : null;
    const selectedImage = typeof l.selectedImage === "string" ? l.selectedImage.trim().slice(0, 500) : null;
    const customText = l.customText ? String(l.customText).trim().slice(0, 400) : null;
    const customImage = isAllowedUploadUrl(l.customImage) ? l.customImage.trim().slice(0, 500) : null;
    lines.push({ productId, quantity, variantLabel, selectedImage, customText, customImage });
  }
  return lines;
}

/**
 * Unified transactional order creation used by standard checkout, 1-click express checkout,
 * and instant product Buy Now. Supports CARD (live gateway), COD, and BANK transfer.
 */
export async function createOrderWithPayment({
  customer,
  rawItems,
  paymentMethod,
  paymentRef = "",
  receiptImage = "",
  senderBank = "",
  senderName = "",
  savedCardId = null,
  newCard = null,
  saveCard = false,
  saveAddress = true,
  couponCode = "",
  idempotencyKey = null,
  deviceId = "",
  clientIp = "",
  user = null,
  settings,
}) {
  const cleanIdemKey = idempotencyKey ? String(idempotencyKey).trim().slice(0, 128) : null;
  if (cleanIdemKey) {
    const existingOrder = await prisma.order.findUnique({
      where: { idempotencyKey: cleanIdemKey },
      include: { items: true },
    });
    if (existingOrder) {
      return { order: existingOrder, status: 200, duplicate: true };
    }
  }
  const paymentMethods = buildPaymentMethods(settings);
  const c = {
    name: String(customer?.name || "").trim(),
    email: String(customer?.email || "").trim().toLowerCase(),
    phone: String(customer?.phone || "").trim(),
    address: String(customer?.address || "").trim(),
    city: String(customer?.city || "").trim(),
    province: String(customer?.province || "").trim(),
    postalCode: String(customer?.postalCode || "").trim() || null,
    notes: String(customer?.notes || "").trim() || null,
  };

  if (!c.name || !c.email || !c.phone || !c.address || !c.city || !c.province) {
    return { error: "Please fill in all required delivery details.", status: 400 };
  }
  const nameCheck = validateFullName(c.name);
  if (!nameCheck.ok) {
    return { error: nameCheck.error, status: 400 };
  }
  c.name = nameCheck.value;
  if (c.address.length < 5) {
    return { error: "Please enter your complete street address.", status: 400 };
  }
  if (c.city.length < 2) {
    return { error: "Please enter your city.", status: 400 };
  }
  const emailCheck = validateEmail(c.email);
  if (!emailCheck.ok) {
    return { error: emailCheck.error, status: 400 };
  }
  c.email = emailCheck.value;
  const phoneCheck = validatePakPhone(c.phone, { required: true });
  if (!phoneCheck.ok) {
    return { error: phoneCheck.error, status: 400 };
  }
  c.phone = phoneCheck.value;
  if (!PROVINCES.includes(c.province)) {
    return { error: "Please select your province.", status: 400 };
  }
  const locCheck = validateCityInProvince(c.city, c.province);
  if (!locCheck.ok) {
    return { error: locCheck.error, status: 400 };
  }
  c.city = locCheck.city;

  const addrCheck = validateStreetAddress(c.address, {
    name: c.name,
    email: c.email,
    phone: c.phone,
    accountName: user?.name || "",
    accountEmail: user?.email || "",
    accountPhone: user?.phone || "",
    city: c.city,
    province: c.province,
  });
  if (!addrCheck.ok) {
    return { error: addrCheck.error, status: 400 };
  }
  c.address = addrCheck.value;

  const method = paymentMethods.find((m) => m.id === paymentMethod);
  if (!method) {
    return {
      error: settings.cardPaymentEnabled
        ? "Please choose a valid payment method (Card, Cash on Delivery, or Bank Transfer)."
        : "Please choose a valid payment method (Cash on Delivery or Bank Transfer).",
      status: 400,
    };
  }

  let cleanRef = String(paymentRef || "").trim();
  if (method.id === "BANK") {
    const bankCheck = validateBankTransferInput(
      { senderBank, senderName, receiptImage },
      { requireSenderDetails: true, requireReceipt: true, requireRef: false }
    );
    if (!bankCheck.ok) {
      return { error: bankCheck.error, status: 400 };
    }
    cleanRef = bankCheck.formattedRef;
  }

  const lines = sanitizeOrderItems(rawItems);
  if (lines.length === 0) {
    return { error: "Your cart is empty.", status: 400 };
  }

  // Validate card details & gateway readiness upfront before locking DB inventory
  let resolvedSavedCard = null;
  let validatedNewCard = null;
  const gateway = getPaymentGatewayStatus();
  if (method.id === "CARD") {
    if (savedCardId) {
      if (!user) return { error: "Please log in to use a saved card.", status: 401 };
      if (savedCardId === "default") {
        resolvedSavedCard = await prisma.savedCard.findFirst({
          where: { userId: user.id },
          orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
        });
      } else {
        const cid = parseInt(savedCardId, 10);
        if (Number.isFinite(cid)) {
          resolvedSavedCard = await prisma.savedCard.findFirst({
            where: { id: cid, userId: user.id },
          });
        }
      }
      if (!resolvedSavedCard) {
        return { error: "Selected saved card was not found. Please add or select a card.", status: 400 };
      }
    } else if (newCard) {
      const check = validateCardInput(newCard, new Date(), {
        rejectTestCards: gateway.live && gateway.environment === "production",
      });
      if (check.error) return { error: check.error, status: 400 };
      validatedNewCard = check.card;
    } else if (!gateway.live) {
      return { error: "Please select a saved card or enter valid card details.", status: 400 };
    }
  }

  const rawCoupon = String(couponCode || "").trim().toUpperCase();

  try {
    const order = await prisma.$transaction(async (tx) => {
      const productIds = [...new Set(lines.map((l) => l.productId))];
      const products = await tx.product.findMany({ where: { id: { in: productIds }, active: true } });
      if (products.length !== productIds.length) {
        throw new Error("Some items in your cart are no longer available.");
      }

      // Strict server-side COD guard: Cash on Delivery is ONLY allowed when every item has allowCod enabled.
      if (method.id === "COD") {
        const codCheck = evaluateCartCodEligibility(products);
        if (!codCheck.codAllowed) {
          throw new Error(
            `Cash on Delivery is not available for: ${codCheck.advanceOnlyItems.join(", ")}. Please pay in advance via Card or Bank Transfer to process your order.`
          );
        }
      }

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
        const gallery = parseProductImages(p);
        let unitPrice = p.price;
        let resolvedVariant = null;
        let resolvedImage = p.image;

        if (state.variants.length > 0) {
          if (!line.variantLabel) {
            throw new Error(`Please select a colour / size option for “${p.name}”.`);
          }
          const vIdx = state.variants.findIndex((x) => x.label === line.variantLabel);
          const v = vIdx >= 0 ? state.variants[vIdx] : null;
          if (!v) throw new Error(`Selected option “${line.variantLabel}” for “${p.name}” is no longer available.`);
          if (v.stock < line.quantity) {
            throw new Error(`Only ${v.stock} left of “${p.name} (${v.label})”. Please update your cart.`);
          }
          v.stock -= line.quantity;
          unitPrice = v.price;
          resolvedVariant = v.label;
          resolvedImage = v.image || gallery[vIdx] || p.image;
          state.stock = state.variants.reduce((sum, x) => sum + x.stock, 0);
        } else {
          if (state.stock < line.quantity) {
            throw new Error(`Only ${state.stock} left of “${p.name}”. Please update your cart.`);
          }
          state.stock -= line.quantity;
          resolvedImage = p.image;
          resolvedVariant = null;
        }

        subtotal += unitPrice * line.quantity;
        items.push({
          productId: p.id,
          name: p.name,
          image: resolvedImage,
          price: unitPrice,
          quantity: line.quantity,
          variantLabel: resolvedVariant,
          customText: line.customText,
          customImage: line.customImage,
        });
      }

      let discount = 0;
      let freeShippingCoupon = false;
      let appliedCoupon = null;
      let appliedCouponId = null;
      let couponFingerprints = null;
      if (rawCoupon) {
        const coupon = await tx.coupon.findUnique({ where: { code: rawCoupon } });
        if (!coupon || !coupon.active) throw new Error("Invalid or inactive promo code.");
        if (coupon.expiresAt && coupon.expiresAt < new Date()) throw new Error("This promo code has expired.");
        if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
          throw new Error("This promo code has reached its usage limit.");
        }
        if (subtotal < coupon.minOrder) {
          throw new Error(`Minimum order of ${formatPKR(coupon.minOrder)} required for code ${coupon.code}.`);
        }

        const cardMeta = resolvedSavedCard || validatedNewCard || null;
        const elig = await checkFirstOrderEligibility(tx, {
          userId: user?.id ?? null,
          email: c.email,
          phone: c.phone,
          address: c.address,
          city: c.city,
          province: c.province,
          deviceId,
          cardMeta,
          ip: clientIp,
        });
        couponFingerprints = elig.fingerprints;

        if (coupon.firstOrderOnly && !elig.eligible) {
          throw new Error(
            `Promo code ${coupon.code} is limited to one first-time order per customer, device, phone, card, or delivery address.`
          );
        }

        const benefit = computeCouponBenefit(coupon, subtotal, {
          shippingFee: settings.shippingFee,
          freeShippingThreshold: settings.freeShippingThreshold,
        });
        discount = benefit.discount;
        freeShippingCoupon = benefit.freeShipping;
        appliedCoupon = coupon.code;
        appliedCouponId = coupon.id;
        await tx.coupon.update({ where: { id: coupon.id }, data: { usedCount: { increment: 1 } } });
      }

      const discountedSubtotal = Math.max(0, subtotal - discount);
      const shipping = freeShippingCoupon
        ? 0
        : shippingFor(discountedSubtotal, settings.freeShippingThreshold, settings.shippingFee);
      const total = discountedSubtotal + shipping;
      const orderNo = makeOrderNo();
      const accessToken = crypto.randomBytes(16).toString("hex");

      // Authorize real card payment via live gateway (never fake PAID when unconfigured!)
      let finalPaymentRef = method.needsRef ? cleanRef : null;
      let finalPaymentStatus = method.needsRef ? "PENDING_VERIFICATION" : "UNPAID";
      let finalStatus = "PENDING";
      let cardBrand = null;
      let cardLast4 = null;
      let paidAt = null;
      let gatewayRedirectUrl = null;

      if (method.id === "CARD") {
        const charge = await authorizeCardPayment({
          amountPkr: total,
          description: `Metal Canvas Order ${orderNo}`,
          savedCard: resolvedSavedCard,
          newCard: resolvedSavedCard ? null : newCard,
          customerEmail: c.email,
          orderNo,
          accessToken,
          entityType: "order",
        });
        if (!charge.ok) {
          throw new Error(charge.error || "Card payment could not be authorized.");
        }
        finalPaymentRef = charge.paymentRef;
        cardBrand = charge.cardBrand;
        cardLast4 = charge.cardLast4;
        if (charge.requiresRedirect && charge.redirectUrl) {
          // Hosted 3DS gateway (Safepay / Stripe Checkout): stay PENDING_VERIFICATION until real gateway callback/webhook confirms payment!
          finalPaymentStatus = "PENDING_VERIFICATION";
          finalStatus = "PENDING";
          paidAt = null;
          gatewayRedirectUrl = charge.redirectUrl;
        } else {
          finalPaymentStatus = "PAID";
          finalStatus = "CONFIRMED";
          paidAt = new Date();
        }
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

      const created = await tx.order.create({
        data: {
          ...c,
          orderNo,
          ...(cleanIdemKey ? { idempotencyKey: cleanIdemKey } : {}),
          accessToken,
          userId: user?.id ?? null,
          paymentMethod: method.id,
          paymentRef: finalPaymentRef,
          paymentStatus: finalPaymentStatus,
          cardBrand,
          cardLast4,
          paidAt,
          status: finalStatus,
          couponCode: appliedCoupon,
          discount,
          subtotal,
          shipping,
          total,
          items: { create: items },
        },
        include: { items: true },
      });

      if (appliedCouponId && couponFingerprints) {
        await recordCouponRedemption(tx, {
          couponId: appliedCouponId,
          orderId: created.id,
          userId: user?.id ?? null,
          fingerprints: couponFingerprints,
        });
      }

      return { created, gatewayRedirectUrl };
    });

    const createdOrder = order.created;
    const gatewayRedirectUrl = order.gatewayRedirectUrl;

    invalidateCacheTags(CACHE_TAGS.PRODUCTS);

    // Save address to logged-in user profile if requested or missing (enables future 1-click checkout)
    if (user && (saveAddress || !user.address)) {
      await prisma.user
        .update({
          where: { id: user.id },
          data: {
            phone: user.phone || c.phone,
            address: user.address || c.address,
            city: user.city || c.city,
            province: user.province || c.province,
            postalCode: user.postalCode || c.postalCode,
          },
        })
        .catch(() => null);
    }

    // Save newly entered card (masked only) to user's 1-click card vault if opted in
    if (user && method.id === "CARD" && !resolvedSavedCard && validatedNewCard && saveCard) {
      const fp = makeCardFingerprint(
        user.id,
        validatedNewCard.brand,
        validatedNewCard.last4,
        validatedNewCard.expMonth,
        validatedNewCard.expYear
      );
      const count = await prisma.savedCard.count({ where: { userId: user.id } });
      if (count < 6) {
        await prisma.$transaction(async (tx) => {
          await tx.savedCard.updateMany({ where: { userId: user.id }, data: { isDefault: false } });
          await tx.savedCard.upsert({
            where: { userId_fingerprint: { userId: user.id, fingerprint: fp } },
            update: { holderName: validatedNewCard.holderName, isDefault: true },
            create: {
              userId: user.id,
              ...validatedNewCard,
              fingerprint: fp,
              isDefault: true,
            },
          });
        }).catch(() => null);
      }
    }

    if (!gatewayRedirectUrl) {
      sendOrderConfirmationEmail(createdOrder, settings).catch(() => null);
    }

    return {
      order: createdOrder,
      ...(gatewayRedirectUrl ? { gatewayRedirectUrl } : {}),
      status: 201,
    };
  } catch (e) {
    // Handle concurrent double-click race cleanly: return the already-created order
    if (cleanIdemKey && e?.code === "P2002") {
      const raced = await prisma.order
        .findUnique({ where: { idempotencyKey: cleanIdemKey }, include: { items: true } })
        .catch(() => null);
      if (raced) return { order: raced, status: 200, duplicate: true };
    }
    return { error: e.message || "Could not place your order.", status: 409 };
  }
}

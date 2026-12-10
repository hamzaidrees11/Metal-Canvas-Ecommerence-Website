// Shared, client-safe constants and helpers for Metal Canvas (Pakistan).

export const DEFAULT_STORE = {
  storeName: "Metal Canvas",
  tagline: "Decorative shelves, art pieces & bespoke metal craft — made in Pakistan",
  phone: "+92 300 1234567",
  email: "hello@metalcanvas.pk",
  city: "Lahore, Pakistan",
  freeShippingThreshold: 10000,
  shippingFee: 250,
  bankNote: "Meezan Bank · Title: Metal Canvas · IBAN PK36 MEZN 0001 2345 6789 0123. Select your bank, enter your account title, and upload your payment receipt screenshot below.",
};

// Backwards-compatible alias
export const STORE = {
  name: DEFAULT_STORE.storeName,
  tagline: DEFAULT_STORE.tagline,
  phone: DEFAULT_STORE.phone,
  email: DEFAULT_STORE.email,
  city: DEFAULT_STORE.city,
};

export const FREE_SHIPPING_THRESHOLD = DEFAULT_STORE.freeShippingThreshold;
export const SHIPPING_FEE = DEFAULT_STORE.shippingFee;

export function shippingFor(subtotal, threshold = FREE_SHIPPING_THRESHOLD, fee = SHIPPING_FEE) {
  const s = Number(subtotal || 0);
  const t = Number(threshold ?? FREE_SHIPPING_THRESHOLD);
  const f = Number(fee ?? SHIPPING_FEE);
  return s <= 0 || s >= t ? 0 : f;
}

/** Formats an integer amount as Pakistani Rupees, e.g. "Rs 12,500". */
export function formatPKR(amount) {
  return `Rs ${Number(amount || 0).toLocaleString("en-PK")}`;
}

export const PROVINCES = [
  "Punjab",
  "Sindh",
  "Khyber Pakhtunkhwa",
  "Balochistan",
  "Islamabad Capital Territory",
  "Gilgit-Baltistan",
  "Azad Jammu & Kashmir",
];

export const COURIERS = ["TCS", "Leopards", "PostEx", "Trax", "M&P", "Lahore Rider"];

/** Returns a direct courier tracking URL for major Pakistani couriers. */
export function courierTrackingUrl(courier, trackingNo) {
  const tn = encodeURIComponent(String(trackingNo || "").trim());
  if (!tn) return null;
  switch (String(courier || "").trim()) {
    case "TCS":
      return `https://www.tcsexpress.com/track/${tn}`;
    case "Leopards":
      return `https://www.leopardscourier.com/leopards-tracking?track_number=${tn}`;
    case "PostEx":
      return `https://postex.pk/tracking?cn=${tn}`;
    case "Trax":
      return `https://sonic.pk/tracking?tracking_number=${tn}`;
    case "M&P":
      return `https://www.mulphilog.com/tracking?consignment=${tn}`;
    default:
      return null;
  }
}

export function buildPaymentMethods(settings = DEFAULT_STORE) {
  const includeCard = settings?.cardPaymentEnabled !== false;
  const methods = [];
  if (includeCard) {
    methods.push({
      id: "CARD",
      label: "Credit / Debit Card",
      note: "Pay securely online with Visa, Mastercard, PayPak, or UnionPay.",
      needsRef: false,
      instant: true,
    });
  }
  methods.push(
    {
      id: "COD",
      label: "Cash on Delivery",
      note: "Pay in cash when your order arrives. Available nationwide on COD-enabled items.",
      needsRef: false,
      instant: false,
    },
    {
      id: "BANK",
      label: "Bank Transfer",
      note: settings.bankNote || DEFAULT_STORE.bankNote,
      needsRef: true,
      instant: false,
    }
  );
  return methods;
}

export const PAYMENT_METHODS = buildPaymentMethods(DEFAULT_STORE);

/**
 * Evaluates whether Cash on Delivery (COD) is allowed for a cart / list of products.
 * COD is ONLY permitted when EVERY item in the order explicitly has `allowCod === true`;
 * otherwise advance payment (Card or Bank Transfer) is mandatory.
 */
export function evaluateCartCodEligibility(items = []) {
  const list = Array.isArray(items) ? items : [];
  if (list.length === 0) return { codAllowed: true, advanceOnlyItems: [] };
  const advanceOnlyItems = [];
  for (const item of list) {
    if (item && item.allowCod !== true) {
      const label = String(item.name || `Product #${item.id || item.productId || ""}`).trim();
      if (label && !advanceOnlyItems.includes(label)) advanceOnlyItems.push(label);
    }
  }
  return {
    codAllowed: advanceOnlyItems.length === 0,
    advanceOnlyItems,
  };
}

export const paymentLabel = (id) => {
  if (id === "CARD") return "Credit / Debit Card";
  return PAYMENT_METHODS.find((m) => m.id === id)?.label ?? id;
};

export const ORDER_STATUSES = ["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"];

export const CUSTOM_ITEM_TYPES = [
  "Decorative Shelf / Wall Rack",
  "Art Piece / Sculpture",
  "Console / Planter / Side Stand",
  "Decorative Jali / Room Partition",
  "Wall Art / Islamic Calligraphy",
  "House / Office Name Plate & Signage",
  "Custom Metal Clock / Frame",
  "Other Custom Metal Craft",
];

export const CUSTOM_FINISHES = [
  "Matte Black Powder Coat",
  "Brushed Gold / Brass",
  "Antique Copper",
  "Steel + Solid Walnut Wood",
  "Steel + Natural Oak Wood",
  "Galvanised Outdoor Weatherproof",
  "Raw Brushed Silver Steel",
  "Custom Colour (describe below)",
];

export const CUSTOM_STATUSES = [
  "NEW",
  "QUOTED",
  "APPROVED",
  "IN_PRODUCTION",
  "READY_FOR_BALANCE",
  "COMPLETED",
  "DECLINED",
];

export const CUSTOM_PAYMENT_STATUSES = [
  "UNPAID",
  "PENDING_VERIFICATION",
  "ADVANCE_PAID",
  "BALANCE_PENDING_VERIFICATION",
  "PAID",
];

export const CUSTOM_ADVANCE_PERCENT = 60;
export const CUSTOM_BALANCE_PERCENT = 40;

/**
 * Splits a custom order's quoted PKR price into the mandatory 60% upfront advance
 * (required before workshop fabrication starts) and remaining 40% final balance
 * (payable when the product is ready prior to dispatch).
 */
export function computeCustomPaymentSplit(quotedPrice) {
  const total = Math.max(0, Math.round(Number(quotedPrice || 0)));
  const advanceAmount = Math.round((total * CUSTOM_ADVANCE_PERCENT) / 100);
  const balanceAmount = Math.max(0, total - advanceAmount);
  return {
    total,
    advancePercent: CUSTOM_ADVANCE_PERCENT,
    balancePercent: CUSTOM_BALANCE_PERCENT,
    advanceAmount,
    balanceAmount,
  };
}

/** Human-readable label for a CustomRequest workflow status. */
export function customStatusLabel(status) {
  switch (String(status || "")) {
    case "NEW":
      return "New Brief";
    case "QUOTED":
      return "Quoted";
    case "APPROVED":
      return "Approved (60% Stage)";
    case "IN_PRODUCTION":
      return "In Production";
    case "READY_FOR_BALANCE":
      return "Ready · 40% Due";
    case "COMPLETED":
      return "Completed & Dispatched";
    case "DECLINED":
      return "Declined";
    default:
      return String(status || "").replace(/_/g, " ");
  }
}

/** Human-readable label for a CustomRequest 60/40 payment status. */
export function customPaymentStatusLabel(paymentStatus) {
  switch (String(paymentStatus || "UNPAID")) {
    case "UNPAID":
      return "Unpaid (60% Advance Required)";
    case "PENDING_VERIFICATION":
      return "60% Advance Verifying";
    case "ADVANCE_PAID":
      return "60% Advance Paid";
    case "BALANCE_PENDING_VERIFICATION":
      return "40% Balance Verifying";
    case "PAID":
      return "100% Paid";
    default:
      return String(paymentStatus || "").replace(/_/g, " ");
  }
}

/** Computes complete 60% advance / 40% balance payment state for a CustomRequest record. */
export function getCustomPaymentState(req = {}) {
  const split = computeCustomPaymentSplit(req?.quotedPrice || 0);
  const advanceAmount =
    Number(req?.advanceAmount) > 0 && Number(req?.advanceAmount) <= split.total
      ? Math.round(Number(req.advanceAmount))
      : split.advanceAmount;
  const balanceAmount =
    Number(req?.balanceAmount) > 0 && advanceAmount + Number(req?.balanceAmount) === split.total
      ? Math.round(Number(req.balanceAmount))
      : Math.max(0, split.total - advanceAmount);

  const status = String(req?.status || "NEW");
  const paymentStatus = String(req?.paymentStatus || "UNPAID");

  const isAdvancePaid = ["ADVANCE_PAID", "BALANCE_PENDING_VERIFICATION", "PAID"].includes(paymentStatus);
  const isAdvancePending = paymentStatus === "PENDING_VERIFICATION";
  const isBalancePaid = paymentStatus === "PAID";
  const isBalancePending = paymentStatus === "BALANCE_PENDING_VERIFICATION";

  const paidSoFar = isBalancePaid ? split.total : isAdvancePaid ? advanceAmount : 0;
  const remainingDue = Math.max(0, split.total - paidSoFar);

  const canPayAdvance =
    split.total > 0 && paymentStatus === "UNPAID" && !["DECLINED", "COMPLETED"].includes(status);
  const canPayBalance =
    split.total > 0 &&
    paymentStatus === "ADVANCE_PAID" &&
    ["READY_FOR_BALANCE", "IN_PRODUCTION", "APPROVED"].includes(status);
  const requiresBalanceNow = split.total > 0 && status === "READY_FOR_BALANCE" && paymentStatus === "ADVANCE_PAID";

  return {
    total: split.total,
    advancePercent: CUSTOM_ADVANCE_PERCENT,
    balancePercent: CUSTOM_BALANCE_PERCENT,
    advanceAmount,
    balanceAmount,
    paidSoFar,
    remainingDue,
    paymentStatus,
    isAdvancePaid,
    isAdvancePending,
    isBalancePaid,
    isBalancePending,
    canPayAdvance,
    canPayBalance,
    requiresBalanceNow,
  };
}

/**
 * Server-side business guard enforcing mandatory 60% advance before workshop processing
 * and mandatory 40% final balance before final completion/dispatch.
 */
export function validateCustomTransition({ nextStatus, nextPaymentStatus }) {
  const s = String(nextStatus || "");
  const p = String(nextPaymentStatus || "UNPAID");
  const hasAdvanceVerified = ["ADVANCE_PAID", "BALANCE_PENDING_VERIFICATION", "PAID"].includes(p);

  if (["IN_PRODUCTION", "READY_FOR_BALANCE", "COMPLETED"].includes(s) && !hasAdvanceVerified) {
    return "Cannot process custom order before the mandatory 60% advance payment is received and verified (ADVANCE_PAID).";
  }
  if (s === "COMPLETED" && p !== "PAID") {
    return "Cannot mark custom order COMPLETED/Dispatched until the remaining 40% balance payment is received and verified (PAID).";
  }
  return null;
}

/** Validates an optional custom-order reference URL (Pinterest, Instagram, Drive, 3D model link, etc.). */
export function sanitizeCustomReferenceLink(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return { ok: true, url: "" };
  if (trimmed.length > 500) {
    return { ok: false, url: "", error: "Reference link is too long (max 500 characters)." };
  }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return {
      ok: false,
      url: "",
      error: "Please enter a web link (e.g. https://pinterest.com/... or Google Drive link), not an email address.",
    };
  }
  let candidate = trimmed;
  if (/^www\./i.test(candidate)) {
    candidate = `https://${candidate}`;
  } else if (!/^[a-z][a-z0-9+.-]*:/i.test(candidate) && /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    const isPrivateOrIp =
      host === "localhost" ||
      host.endsWith(".local") ||
      /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) ||
      !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,24}$/.test(host);
    if (
      (parsed.protocol !== "https:" && parsed.protocol !== "http:") ||
      parsed.username ||
      parsed.password ||
      isPrivateOrIp
    ) {
      return {
        ok: false,
        url: "",
        error: "Please enter a valid reference link (e.g. https://pinterest.com/... or Google Drive link).",
      };
    }
    return { ok: true, url: parsed.toString() };
  } catch {
    return {
      ok: false,
      url: "",
      error: "Please enter a valid reference link (e.g. https://pinterest.com/... or Google Drive link).",
    };
  }
}

/** Combines customer description and optional validated reference link for storage in CustomRequest.description. */
export function composeCustomBrief(description, referenceLink = "") {
  const text = String(description || "").trim();
  const link = String(referenceLink || "").trim();
  if (!link) return text;
  return `${text}\n\nReference Link: ${link}`;
}

/** Splits stored CustomRequest.description into clean text plus an optional safe clickable reference link. */
export function splitCustomBrief(rawDescription) {
  const raw = String(rawDescription || "").trim();
  const match = raw.match(/(?:\r?\n){1,2}Reference Link:\s*(https?:\/\/\S+)\s*$/i);
  if (!match) return { text: raw, referenceLink: "" };
  const check = sanitizeCustomReferenceLink(match[1]);
  if (!check.ok || !check.url) return { text: raw, referenceLink: "" };
  return {
    text: raw.slice(0, match.index).trim(),
    referenceLink: check.url,
  };
}

/** Accepts 03XXXXXXXXX, 923XXXXXXXXX or +923XXXXXXXXX (spaces/dashes allowed). */
export function isValidPakPhone(phone) {
  const p = String(phone || "").replace(/[\s-]/g, "");
  return /^(\+92|92|0)3\d{9}$/.test(p);
}

/** Normalises Pakistani mobile numbers to 923XXXXXXXXX for matching. */
export function normalizePakPhone(phone) {
  const p = String(phone || "").replace(/[\s\-+]/g, "");
  if (p.startsWith("03") && p.length === 11) return `92${p.slice(1)}`;
  return p;
}

export function slugify(text) {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function parseJsonArray(raw) {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Returns true if the URL points to a supported video file (.mp4, .webm, .mov, or Cloudinary video). */
export function isVideoMediaUrl(url) {
  if (typeof url !== "string") return false;
  const u = url.trim();
  if (!u) return false;
  if (/^https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\//i.test(u)) return true;
  const cleanPath = u.split(/[?#]/)[0];
  return /\.(mp4|webm|mov|m4v)$/i.test(cleanPath);
}

/** Returns ALL unique media URLs (main photo + extra photos + videos) for the PDP gallery. */
export function parseProductMedia(product) {
  const extras = parseJsonArray(product?.images).filter((u) => typeof u === "string" && u.trim());
  const all = [product?.image, ...extras].filter(Boolean);
  return [...new Set(all)];
}

/** Returns ONLY image URLs (excluding product videos) for cards, colour swatches, and Schema.org JSON-LD. */
export function parseProductImages(product) {
  return parseProductMedia(product).filter((u) => !isVideoMediaUrl(u));
}

/** Returns ONLY video URLs attached to a product. */
export function parseProductVideos(product) {
  return parseProductMedia(product).filter((u) => isVideoMediaUrl(u));
}

export function parseProductVariants(raw) {
  return parseJsonArray(raw)
    .filter((v) => v && typeof v === "object" && String(v.label || "").trim() && Number(v.price) > 0)
    .map((v) => {
      const price = Math.round(Number(v.price));
      const rawCompare = v.comparePrice ? Math.round(Number(v.comparePrice)) : null;
      const rawImg = typeof v.image === "string" ? v.image.trim() : "";
      const rawAvail = String(v.availability || "").trim().toLowerCase();
      const availability = rawAvail === "made-to-order" ? "made-to-order" : rawAvail === "ready-made" ? "ready-made" : null;
      return {
        label: String(v.label).trim(),
        size: String(v.size || "").trim(),
        finish: String(v.finish || "").trim(),
        image: rawImg && isSafeMediaUrl(rawImg) ? rawImg : null,
        price,
        comparePrice: rawCompare && rawCompare > price ? rawCompare : null,
        stock: Math.max(0, Math.round(Number(v.stock ?? 0))),
        ...(availability ? { availability } : {}),
      };
    });
}

/**
 * Resolves the customer-facing price, crossed-out original (compare-at) price, and
 * discount percentage consistently across Product Cards, Product Detail Pages, and Wishlist.
 * Ensures that whenever a discount badge is displayed, the original price is always shown too.
 */
export function resolveProductPricing(product, activeVariant = null) {
  const basePrice = Math.max(0, Math.round(Number(product?.price) || 0));
  const rawBaseCompare = product?.comparePrice ? Math.round(Number(product.comparePrice)) : null;
  const baseCompare = rawBaseCompare && rawBaseCompare > basePrice ? rawBaseCompare : null;
  const variants = parseProductVariants(product?.variants);

  let target = activeVariant && typeof activeVariant === "object" ? activeVariant : null;
  if (!target && variants.length > 0) {
    target = variants.reduce((min, v) => (v.price < min.price ? v : min), variants[0]);
  }

  const price = target ? Math.max(0, Math.round(Number(target.price) || 0)) : basePrice;
  const rawTargetCompare = target?.comparePrice ? Math.round(Number(target.comparePrice)) : null;

  let originalPrice = null;
  if (rawTargetCompare && rawTargetCompare > price) {
    originalPrice = rawTargetCompare;
  } else if (baseCompare && baseCompare > price) {
    originalPrice = baseCompare;
  }

  const onSale = Boolean(originalPrice && originalPrice > price && price > 0);
  const discountPercent = onSale ? Math.round((1 - price / originalPrice) * 100) : 0;
  const hasMultiplePrices = variants.length > 1 && new Set(variants.map((v) => v.price)).size > 1;

  return {
    price,
    originalPrice: onSale ? originalPrice : null,
    onSale,
    discountPercent,
    hasMultiplePrices,
  };
}

/**
 * Builds selectable variant options for a product on PDP and Checkout.
 * Options are ONLY exposed when the admin explicitly created product variants.
 * Extra gallery photos on a single-item product are showcase angles, NOT fake options.
 */
export function buildProductColorOptions(product) {
  if (!product) return { mode: "none", options: [] };
  const gallery = parseProductImages(product);
  const variants = parseProductVariants(product.variants);

  if (variants.length > 0) {
    return {
      mode: "variants",
      options: variants.map((v, idx) => ({
        key: v.label,
        label: v.label,
        finish: v.finish || "",
        size: v.size || "",
        price: v.price,
        comparePrice: v.comparePrice,
        stock: v.stock,
        image: v.image || gallery[idx] || product.image,
      })),
    };
  }

  return { mode: "none", options: [] };
}

/** Computes whole-PKR subtotal discount for a validated coupon (0 for FREE_SHIPPING). */
export function computeCouponDiscount(coupon, subtotal) {
  if (!coupon || !coupon.active) return 0;
  if (subtotal < (coupon.minOrder || 0)) return 0;
  if (coupon.type === "FREE_SHIPPING") return 0;
  if (coupon.type === "PERCENT") {
    return Math.min(subtotal, Math.round((subtotal * coupon.value) / 100));
  }
  return Math.min(subtotal, Math.max(0, Number(coupon.value || 0)));
}

/** Human-readable short summary of a coupon benefit (e.g. "10% off", "Rs 500 off", "Free delivery"). */
export function formatCouponLabel(coupon) {
  if (!coupon) return "";
  if (coupon.type === "FREE_SHIPPING") return "Free delivery";
  if (coupon.type === "PERCENT") return `${coupon.value}% off`;
  return `${formatPKR(coupon.value)} off`;
}

/** Computes complete coupon benefit including subtotal discount and/or free shipping savings. */
export function computeCouponBenefit(
  coupon,
  subtotal,
  { shippingFee = SHIPPING_FEE, freeShippingThreshold = FREE_SHIPPING_THRESHOLD } = {}
) {
  const sub = Math.max(0, Number(subtotal || 0));
  if (!coupon || !coupon.active || sub <= 0 || sub < (coupon.minOrder || 0)) {
    return { discount: 0, freeShipping: false, shippingSaved: 0, totalSavings: 0 };
  }
  if (coupon.type === "FREE_SHIPPING") {
    const shippingSaved = shippingFor(sub, freeShippingThreshold, shippingFee);
    return { discount: 0, freeShipping: true, shippingSaved, totalSavings: shippingSaved };
  }
  const discount = computeCouponDiscount(coupon, sub);
  return { discount, freeShipping: false, shippingSaved: 0, totalSavings: discount };
}

/**
 * Selects the best eligible auto-apply coupon for the customer's cart + first-order status,
 * plus the closest next unlockable auto-apply offer if the cart is just short of a minOrder.
 */
export function pickBestAutoCoupon(
  coupons = [],
  {
    subtotal = 0,
    isFirstOrder = false,
    shippingFee = SHIPPING_FEE,
    freeShippingThreshold = FREE_SHIPPING_THRESHOLD,
    now = new Date(),
  } = {}
) {
  const sub = Math.max(0, Number(subtotal || 0));
  const candidates = (Array.isArray(coupons) ? coupons : []).filter((c) => {
    if (!c || !c.active || !c.autoApply) return false;
    if (c.expiresAt && new Date(c.expiresAt) < now) return false;
    if (c.maxUses !== null && c.maxUses !== undefined && Number(c.usedCount || 0) >= Number(c.maxUses)) return false;
    if (c.firstOrderOnly && !isFirstOrder) return false;
    return true;
  });

  let best = null;
  let nextUnlock = null;

  for (const c of candidates) {
    const minOrder = Math.max(0, Number(c.minOrder || 0));
    if (sub >= minOrder) {
      const benefit = computeCouponBenefit(c, sub, { shippingFee, freeShippingThreshold });
      if (benefit.totalSavings <= 0) continue;
      if (
        !best ||
        benefit.totalSavings > best.totalSavings ||
        (benefit.totalSavings === best.totalSavings && Boolean(c.firstOrderOnly) && !best.firstOrderOnly) ||
        (benefit.totalSavings === best.totalSavings && benefit.discount > best.discount)
      ) {
        best = {
          code: c.code,
          type: c.type,
          value: c.value,
          minOrder,
          firstOrderOnly: Boolean(c.firstOrderOnly),
          autoApply: true,
          ...benefit,
        };
      }
    } else if (sub > 0) {
      if (c.type === "FREE_SHIPPING" && freeShippingThreshold > 0 && minOrder >= freeShippingThreshold) continue;
      const amountNeeded = minOrder - sub;
      if (!nextUnlock || amountNeeded < nextUnlock.amountNeeded) {
        nextUnlock = {
          code: c.code,
          type: c.type,
          value: c.value,
          minOrder,
          firstOrderOnly: Boolean(c.firstOrderOnly),
          amountNeeded,
        };
      }
    }
  }

  return { best, nextUnlock };
}

/** Accepts either local /api/uploads/ paths or permanent Cloudinary HTTPS URLs. */
export function isAllowedUploadUrl(url) {
  if (typeof url !== "string") return false;
  const u = url.trim();
  if (u.includes("..")) return false;
  return (
    /^\/api\/uploads\/[\w-]+\.(jpg|png|webp|mp4|webm|mov)$/i.test(u) ||
    /^https:\/\/res\.cloudinary\.com\/[^\s]+$/i.test(u)
  );
}

/** Validates product/CMS image & video URLs (blocks javascript:, data:, and protocol-relative XSS). */
export function isSafeMediaUrl(url) {
  if (typeof url !== "string") return false;
  const u = url.trim();
  if (!u || u.startsWith("//") || u.includes("..")) return false;
  return u.startsWith("/") || /^https?:\/\/[^\s]+$/i.test(u);
}

/**
 * Automatically upgrades Cloudinary URLs to WebP/AVIF (f_auto,q_auto) and caps width
 * for fast loading on slow mobile networks without changing non-Cloudinary paths.
 */
export function optimizeImageUrl(url, width = 800) {
  if (typeof url !== "string") return "";
  const u = url.trim();
  if (!u.startsWith("https://res.cloudinary.com/") || !u.includes("/image/upload/")) return u;
  if (u.includes("/image/upload/f_auto")) return u;
  const w = Math.max(160, Math.min(2000, Math.round(Number(width) || 800)));
  return u.replace("/image/upload/", `/image/upload/f_auto,q_auto,c_limit,w_${w}/`);
}

/** Optimizes Cloudinary video URLs with automatic codec/quality for smooth mobile playback. */
export function optimizeVideoUrl(url) {
  if (typeof url !== "string") return "";
  const u = url.trim();
  if (!u.startsWith("https://res.cloudinary.com/") || !u.includes("/video/upload/")) return u;
  if (u.includes("/video/upload/q_auto")) return u;
  return u.replace("/video/upload/", "/video/upload/q_auto,f_auto/");
}

/** Derives a fast JPG poster frame from a Cloudinary video URL (or falls back to product cover image). */
export function videoPosterUrl(url, fallback = "") {
  if (typeof url !== "string") return fallback;
  const u = url.trim();
  if (u.startsWith("https://res.cloudinary.com/") && u.includes("/video/upload/")) {
    const withTransform = u.replace("/video/upload/", "/video/upload/so_0,f_jpg,q_auto,w_640/");
    return withTransform.replace(/\.(mp4|webm|mov|m4v)(\?.*)?$/i, ".jpg");
  }
  return fallback;
}

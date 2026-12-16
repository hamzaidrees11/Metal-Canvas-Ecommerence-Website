/**
 * UNIT TEST SUITE — Metal Canvas Automated E-Commerce Platform
 * Covers every pure business-logic helper, parser, validator, CMS deep-merger,
 * pricing/shipping/coupon calculator, 1-click card vault (Luhn/PCI), SMTP diagnostics,
 * security URL guard, and rate limiter.
 *
 * Run: npm run test:unit
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

import {
  DEFAULT_STORE,
  PROVINCES,
  ORDER_STATUSES,
  CUSTOM_ITEM_TYPES,
  CUSTOM_FINISHES,
  CUSTOM_STATUSES,
  CUSTOM_PAYMENT_STATUSES,
  computeCustomPaymentSplit,
  evaluateCartCodEligibility,
  getCustomPaymentState,
  validateCustomTransition,
  sanitizeCustomReferenceLink,
  composeCustomBrief,
  splitCustomBrief,
  courierTrackingUrl,
  shippingFor,
  formatPKR,
  buildPaymentMethods,
  paymentLabel,
  isValidPakPhone,
  normalizePakPhone,
  slugify,
  parseJsonArray,
  parseProductImages,
  parseProductVariants,
  resolveProductPricing,
  buildProductColorOptions,
  computeCouponDiscount,
  computeCouponBenefit,
  formatCouponLabel,
  pickBestAutoCoupon,
  isAllowedUploadUrl,
  isSafeMediaUrl,
  optimizeImageUrl,
} from "../lib/store.js";

import { DEFAULT_SITE_CONTENT, FONT_PRESETS, THEME_PRESETS, mergeSiteContent } from "../lib/site-content-defaults.js";
import { parseProductInput } from "../lib/catalog-validation.js";
import { checkRateLimit, getClientIp, resetRateLimitKey } from "../lib/rate-limit-core.js";
import {
  detectCardBrand,
  formatCardLabel,
  formatCardNumber,
  isValidExpiry,
  isValidLuhn,
  validateCardInput,
} from "../lib/card-utils.js";
import { diagnoseSmtpError, getSmtpStatus, resolveSiteUrl, resolveSmtpConfig } from "../lib/email-config.js";
import { diagnoseCloudinaryError, getCloudinaryStatus, resolveCloudinaryConfig } from "../lib/cloudinary-config.js";
import {
  buildBreadcrumbLd,
  buildCustomServiceLd,
  buildFaqLd,
  buildHomeWebPageLd,
  buildOrganizationAndWebsiteLd,
  buildProductLd,
} from "../lib/seo.js";
import {
  DEFAULT_INDEXNOW_KEY,
  buildIndexNowPayload,
  getIndexNowConfig,
  submitUrlsToIndexNow,
} from "../lib/indexnow.js";
import { resolveDirectMigrationUrl } from "../lib/db-url.js";
import { makeIdempotencyKey } from "../lib/fetch-safe.js";
import {
  buildAntiAbuseFingerprints,
  canonicalizeEmail,
  createDeviceId,
  normalizeDeliveryAddress,
  signDeviceId,
  verifyDeviceCookie,
} from "../lib/coupon-guard-core.js";
import { VERIFIED_REVIEW_ORDER_STATUSES, classifyReviewEligibility } from "../lib/reviews-core.js";
import { resolveConfiguredAdmin, syncAdminAccount } from "../lib/admin-sync-core.js";
import { CUSTOM_STAGE_STEPS, extractPaymentReceiptImages, getCustomStageProgress } from "../lib/custom-stages.js";
import { composeAdminNotesWithReceipt } from "../lib/custom-receipt.js";
import {
  customReceiptPdfFilename,
  generateCustomReceiptPdf,
  generateOrderInvoicePdf,
  orderInvoicePdfFilename,
} from "../lib/receipt-pdf.js";

describe("Unit 1: Pricing, Currency & Shipping Module (lib/store.js)", () => {
  it("formats Pakistani Rupee amounts consistently", () => {
    assert.equal(formatPKR(0), "Rs 0");
    assert.equal(formatPKR(4500), "Rs 4,500");
    assert.equal(formatPKR(125000), "Rs 125,000");
    assert.equal(formatPKR(null), "Rs 0");
  });

  it("calculates free shipping at or above threshold and flat fee below", () => {
    assert.equal(shippingFor(0), 0);
    assert.equal(shippingFor(-100), 0);
    assert.equal(shippingFor(9999, 10000, 250), 250);
    assert.equal(shippingFor(10000, 10000, 250), 0);
    assert.equal(shippingFor(25000, 10000, 250), 0);
  });

  it("supports custom store shipping thresholds and fees from Admin Settings", () => {
    assert.equal(shippingFor(14999, 15000, 400), 400);
    assert.equal(shippingFor(15000, 15000, 400), 0);
    assert.equal(shippingFor(1000, 0, 300), 0);
  });
});

describe("Unit 2: Promo / Coupon Discount Engine (lib/store.js)", () => {
  it("computes percentage discount accurately with rounding", () => {
    const c = { active: true, type: "PERCENT", value: 10, minOrder: 3000 };
    assert.equal(computeCouponDiscount(c, 10000), 1000);
    assert.equal(computeCouponDiscount(c, 4555), 456);
    assert.equal(computeCouponDiscount(c, 2999), 0);
  });

  it("computes fixed PKR discount and never exceeds subtotal", () => {
    const c = { active: true, type: "FIXED", value: 500, minOrder: 0 };
    assert.equal(computeCouponDiscount(c, 5000), 500);
    assert.equal(computeCouponDiscount(c, 300), 300);
  });

  it("returns 0 for inactive or null coupons", () => {
    assert.equal(computeCouponDiscount(null, 10000), 0);
    assert.equal(computeCouponDiscount({ active: false, type: "PERCENT", value: 20, minOrder: 0 }, 10000), 0);
  });
});

describe("Unit 3: Pakistani Phone Validation & Normalization", () => {
  it("accepts valid 03xx, 923xx, +923xx formats with spaces/dashes", () => {
    assert.equal(isValidPakPhone("03001234567"), true);
    assert.equal(isValidPakPhone("0321-1234567"), true);
    assert.equal(isValidPakPhone("+92 345 1234567"), true);
    assert.equal(isValidPakPhone("923331234567"), true);
  });

  it("rejects invalid, landline, too-short, or non-numeric phone numbers", () => {
    assert.equal(isValidPakPhone(""), false);
    assert.equal(isValidPakPhone("04235761234"), false);
    assert.equal(isValidPakPhone("0300123456"), false);
    assert.equal(isValidPakPhone("030012345678"), false);
    assert.equal(isValidPakPhone("0300abc4567"), false);
  });

  it("normalizes local 03xx and +923xx to matching 923xx format for guest tracking", () => {
    assert.equal(normalizePakPhone("0300-1234567"), "923001234567");
    assert.equal(normalizePakPhone("+92 300 1234567"), "923001234567");
    assert.equal(normalizePakPhone("923001234567"), "923001234567");
  });
});

describe("Unit 4: Slugs, Constants, Couriers & Payment Methods (No JazzCash)", () => {
  it("slugifies category and product names cleanly", () => {
    assert.equal(slugify("Decorative Shelves"), "decorative-shelves");
    assert.equal(slugify("  Bismillah Calligraphy — Gold Frame! "), "bismillah-calligraphy-gold-frame");
    assert.equal(slugify("Stands & Tabletop Decor"), "stands-tabletop-decor");
  });

  it("exposes ONLY Card, COD & Bank Transfer (NO JazzCash or Easypaisa)", () => {
    const methods = buildPaymentMethods({
      bankNote: "HBL IBAN PK00",
    });
    assert.deepEqual(
      methods.map((m) => m.id),
      ["CARD", "COD", "BANK"]
    );
    assert.equal(methods.find((m) => m.id === "JAZZCASH"), undefined);
    assert.equal(methods.find((m) => m.id === "EASYPAISA"), undefined);
    assert.equal(methods.find((m) => m.id === "CARD").instant, true);
    assert.equal(methods.find((m) => m.id === "COD").needsRef, false);
    assert.equal(methods.find((m) => m.id === "BANK").note, "HBL IBAN PK00");
    assert.equal(methods.find((m) => m.id === "BANK").needsRef, true);
    assert.equal(paymentLabel("CARD"), "Credit / Debit Card");
    assert.equal(paymentLabel("COD"), "Cash on Delivery");
  });

  it("generates live courier tracking URLs for Pakistani couriers", () => {
    assert.ok(courierTrackingUrl("TCS", "123456").includes("tcsexpress.com"));
    assert.ok(courierTrackingUrl("Leopards", "LP-99").includes("leopardscourier.com"));
    assert.ok(courierTrackingUrl("PostEx", "PX-11").includes("postex.pk"));
    assert.equal(courierTrackingUrl("Lahore Rider", "123"), null);
    assert.equal(courierTrackingUrl("TCS", ""), null);
  });

  it("exposes complete Pakistan provinces, order statuses & custom design studio lists", () => {
    assert.equal(PROVINCES.length, 7);
    assert.deepEqual(ORDER_STATUSES, ["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"]);
    assert.ok(CUSTOM_ITEM_TYPES.includes("Decorative Shelf / Wall Rack"));
    assert.ok(CUSTOM_FINISHES.includes("Steel + Solid Walnut Wood"));
    assert.deepEqual(CUSTOM_STATUSES, [
      "NEW",
      "QUOTED",
      "APPROVED",
      "IN_PRODUCTION",
      "READY_FOR_BALANCE",
      "COMPLETED",
      "DECLINED",
    ]);
    assert.ok(DEFAULT_STORE.storeName);
    assert.equal(DEFAULT_STORE.whatsapp, undefined);
    assert.equal(DEFAULT_STORE.jazzcashNote, undefined);
  });
});

describe("Unit 5: Gallery & Variant Parsing + Sanitization", () => {
  it("parses JSON arrays safely and handles malformed input", () => {
    assert.deepEqual(parseJsonArray('["a","b"]'), ["a", "b"]);
    assert.deepEqual(parseJsonArray(["x"]), ["x"]);
    assert.deepEqual(parseJsonArray("{broken json"), []);
    assert.deepEqual(parseJsonArray(null), []);
  });

  it("deduplicates main image and extra gallery images", () => {
    const imgs = parseProductImages({
      image: "/images/metal_shelf.jpg",
      images: JSON.stringify(["/images/metal_shelf.jpg", "/images/console_stand.jpg", ""]),
    });
    assert.deepEqual(imgs, ["/images/metal_shelf.jpg", "/images/console_stand.jpg"]);
  });

  it("sanitizes variants: drops invalid rows, clamps negative stock, ignores comparePrice <= price", () => {
    const variants = parseProductVariants(
      JSON.stringify([
        { label: "24 in · Gold", size: "24 in", finish: "Gold", price: 8900.4, comparePrice: 10500, stock: 5 },
        { label: "30 in · Black", size: "30 in", finish: "Black", price: 11000, comparePrice: 9000, stock: -3 },
        { label: "", price: 5000, stock: 2 },
        { label: "Free broken", price: 0, stock: 2 },
      ])
    );
    assert.equal(variants.length, 2);
    assert.equal(variants[0].price, 8900);
    assert.equal(variants[0].comparePrice, 10500);
    assert.equal(variants[1].comparePrice, null);
    assert.equal(variants[1].stock, 0);
  });
});

describe("Unit 6: Upload & Media URL Security Guards", () => {
  it("allows only safe local upload paths and Cloudinary HTTPS URLs for customer uploads", () => {
    assert.equal(isAllowedUploadUrl("/api/uploads/custom-1700000-abcd1234.jpg"), true);
    assert.equal(isAllowedUploadUrl("https://res.cloudinary.com/demo/image/upload/v1/metal-canvas/custom/pic.png"), true);
    assert.equal(isAllowedUploadUrl("/api/uploads/../../.env"), false);
    assert.equal(isAllowedUploadUrl("http://evil.com/shell.jpg"), false);
    assert.equal(isAllowedUploadUrl("javascript:alert(1)"), false);
    assert.equal(isAllowedUploadUrl(""), false);
  });

  it("blocks XSS schemes and path traversal in product/CMS media URLs", () => {
    assert.equal(isSafeMediaUrl("/images/metal_shelf.jpg"), true);
    assert.equal(isSafeMediaUrl("https://res.cloudinary.com/demo/img.webp"), true);
    assert.equal(isSafeMediaUrl("javascript:alert(1)"), false);
    assert.equal(isSafeMediaUrl("data:text/html,<script>alert(1)</script>"), false);
    assert.equal(isSafeMediaUrl("//evil.com/x.jpg"), false);
    assert.equal(isSafeMediaUrl("/images/../.env"), false);
  });
});

describe("Unit 7: Admin Product Input Validator (lib/catalog-validation.js)", () => {
  const validBody = {
    name: "Steel & Walnut Floating Shelf",
    description: "Hand-welded 16-gauge steel shelf with walnut wood.",
    image: "/images/metal_shelf.jpg",
    images: ["/images/console_stand.jpg", "javascript:alert(1)", "/images/console_stand.jpg"],
    price: 11500,
    comparePrice: 13500,
    stock: 10,
    categoryId: 3,
    customizable: true,
    customPrompt: "Enter wall width",
    variants: [{ label: "36 in", size: "36 in", finish: "Black", price: 11500, stock: 10 }],
  };

  it("accepts valid product input and strips unsafe gallery URLs", () => {
    const res = parseProductInput(validBody);
    assert.ok(res.data && !res.error);
    assert.equal(res.data.price, 11500);
    assert.deepEqual(JSON.parse(res.data.images), ["/images/console_stand.jpg"]);
    assert.equal(res.data.customizable, true);
  });

  it("rejects missing fields, invalid prices, comparePrice <= price, negative stock, and XSS image URL", () => {
    assert.ok(parseProductInput({ ...validBody, name: "" }).error);
    assert.ok(parseProductInput({ ...validBody, image: "javascript:alert(1)" }).error);
    assert.ok(parseProductInput({ ...validBody, price: 0 }).error);
    assert.ok(parseProductInput({ ...validBody, comparePrice: 11500 }).error);
    assert.ok(parseProductInput({ ...validBody, stock: -1 }).error);
    assert.ok(parseProductInput({ ...validBody, categoryId: 0 }).error);
  });
});

describe("Unit 8: Visual Page Customizer CMS Deep Merge (lib/site-content-defaults.js)", () => {
  it("has all 5 theme presets with complete CSS tokens", () => {
    assert.deepEqual(Object.keys(THEME_PRESETS), ["brass", "copper", "emerald", "slate", "obsidian"]);
    for (const preset of Object.values(THEME_PRESETS)) {
      assert.ok(preset.bg && preset.surface && preset.brass && preset.steel);
    }
  });

  it("deep-merges partial CMS overrides without mutating defaults or losing sibling cards", () => {
    const beforeTitle = DEFAULT_SITE_CONTENT.dualShowcase.customCard.title;
    const merged = mergeSiteContent({
      theme: { preset: "copper" },
      hero: { headingBefore: "Custom Heading —" },
      dualShowcase: { readyCard: { title: "Updated Ready Title" } },
    });
    assert.equal(merged.theme.preset, "copper");
    assert.equal(merged.hero.headingBefore, "Custom Heading —");
    assert.equal(merged.hero.headingItalic, DEFAULT_SITE_CONTENT.hero.headingItalic);
    assert.equal(merged.dualShowcase.readyCard.title, "Updated Ready Title");
    assert.equal(merged.dualShowcase.customCard.title, beforeTitle);
    assert.notEqual(DEFAULT_SITE_CONTENT.dualShowcase.readyCard.title, "Updated Ready Title");
  });
});

describe("Unit 9: Sliding-Window Rate Limiter (lib/rate-limit-core.js)", () => {
  it("allows requests up to limit, blocks excess, and isolates keys", () => {
    const k1 = `unit-test-a-${Date.now()}`;
    const k2 = `unit-test-b-${Date.now()}`;
    resetRateLimitKey(k1);
    resetRateLimitKey(k2);

    assert.equal(checkRateLimit(k1, { limit: 2, windowMs: 10_000 }).allowed, true);
    assert.equal(checkRateLimit(k1, { limit: 2, windowMs: 10_000 }).allowed, true);
    const blocked = checkRateLimit(k1, { limit: 2, windowMs: 10_000 });
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds >= 1);

    assert.equal(checkRateLimit(k2, { limit: 2, windowMs: 10_000 }).allowed, true);
    resetRateLimitKey(k1);
    resetRateLimitKey(k2);
  });

  it("extracts real client IP from x-forwarded-for proxy header (Heroku Router)", () => {
    const req1 = { headers: new Headers({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" }) };
    const req2 = { headers: new Headers({ "x-real-ip": "198.51.100.7" }) };
    const req3 = { headers: new Headers() };
    assert.equal(getClientIp(req1), "203.0.113.5");
    assert.equal(getClientIp(req2), "198.51.100.7");
    assert.equal(getClientIp(req3), "local");
  });
});

describe("Unit 10: 1-Click Card Vault & PCI Validation (lib/card-utils.js)", () => {
  it("detects Visa, Mastercard, PayPak & UnionPay and formats card numbers", () => {
    assert.equal(detectCardBrand("4242424242424242"), "Visa");
    assert.equal(detectCardBrand("5555555555554444"), "Mastercard");
    assert.equal(detectCardBrand("6221260000000001"), "UnionPay");
    assert.equal(detectCardBrand("2205123456789012"), "PayPak");
    assert.equal(formatCardNumber("4242424242424242"), "4242 4242 4242 4242");
  });

  it("validates Luhn checksum and expiry dates accurately", () => {
    const now = new Date("2026-12-04T00:00:00Z");
    assert.equal(isValidLuhn("4242 4242 4242 4242"), true);
    assert.equal(isValidLuhn("4242 4242 4242 4243"), false);
    assert.equal(isValidLuhn("1234"), false);
    assert.equal(isValidExpiry(12, 2026, now), true);
    assert.equal(isValidExpiry(1, 2029, now), true);
    assert.equal(isValidExpiry(11, 2026, now), false);
    assert.equal(isValidExpiry(13, 2029, now), false);
  });

  it("returns ONLY PCI-safe masked card metadata (never leaks PAN or CVV)", () => {
    const now = new Date("2026-12-04T00:00:00Z");
    const res = validateCardInput(
      { holderName: "Hamza Idrees", number: "4242 4242 4242 4242", expMonth: "08", expYear: "28", cvv: "123" },
      now
    );
    assert.equal(res.valid, true);
    assert.equal(res.card.brand, "Visa");
    assert.equal(res.card.last4, "4242");
    assert.equal(res.card.expYear, 2028);
    assert.equal(res.card.number, undefined);
    assert.equal(res.card.cvv, undefined);
    assert.equal(formatCardLabel(res.card), "Visa •••• 4242 (08/28)");

    assert.ok(validateCardInput({ holderName: "H", number: "4242424242424242", expMonth: 8, expYear: 2028, cvv: "123" }, now).error);
    assert.ok(validateCardInput({ holderName: "Hamza", number: "4242424242424242", expMonth: 8, expYear: 2028, cvv: "12" }, now).error);
  });
});

describe("Unit 11: Live SMTP Email Config, Auto-TLS & Diagnostics (lib/email-config.js)", () => {
  it("strips Gmail App Password spaces, auto-enables SSL on port 465, and masks secrets", () => {
    const cfg = resolveSmtpConfig({
      SMTP_HOST: "  smtp.gmail.com  ",
      SMTP_PORT: "465",
      SMTP_USER: " owner@gmail.com ",
      SMTP_PASS: "abcd efgh ijkl mnop",
      NODE_ENV: "production",
    });
    assert.equal(cfg.configured, true);
    assert.equal(cfg.host, "smtp.gmail.com");
    assert.equal(cfg.port, 465);
    assert.equal(cfg.secure, true);
    assert.equal(cfg.pass, "abcdefghijklmnop");
    assert.equal(cfg.siteUrl, "https://www.metalcanvas.me");

    const safeStatus = getSmtpStatus({
      SMTP_HOST: "smtp.gmail.com",
      SMTP_PORT: "587",
      SMTP_USER: "owner@gmail.com",
      SMTP_PASS: "secret-password",
    });
    assert.equal(safeStatus.configured, true);
    assert.equal(safeStatus.secure, false);
    assert.equal(safeStatus.userMasked, "ow***@gmail.com");
    assert.equal(safeStatus.pass, undefined);
  });

  it("reports missing vars & actionable SMTP error hints cleanly", () => {
    const status = getSmtpStatus({});
    assert.equal(status.configured, false);
    assert.deepEqual(status.missingVars, ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"]);
    assert.equal(resolveSiteUrl({ NODE_ENV: "production" }), "https://www.metalcanvas.me");
    assert.ok(diagnoseSmtpError({ code: "EAUTH", message: "535 BadCredentials" }).includes("App Password"));
    assert.ok(diagnoseSmtpError({ message: "wrong version number" }, { port: 465 }).includes("TLS mismatch"));
  });
});

describe("Unit 12: Zero-WhatsApp, Zero-JazzCash & Zero-Easypaisa Storefront Compliance", () => {
  it("has zero wa.me, WhatsApp, JazzCash, or Easypaisa references in core app/lib/components source files", () => {
    const checkDirs = ["app", "components", "lib"];
    const matches = [];
    function walk(dir) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(js|jsx|mjs)$/.test(entry.name)) {
          const text = fs.readFileSync(full, "utf8");
          if (/whatsapp|wa\.me|jazzcash|easypaisa/i.test(text)) matches.push(full);
        }
      }
    }
    for (const d of checkDirs) walk(path.resolve(process.cwd(), d));
    assert.deepEqual(matches, [], `Unexpected WhatsApp/JazzCash/Easypaisa references found in: ${matches.join(", ")}`);
  });
});

describe("Unit 13: Cloudinary Config Auto-Cleanup & Diagnostics (lib/cloudinary-config.js)", () => {
  it("auto-strips accidental CLOUDINARY_URL= prefix and quotes from Heroku Config Vars", () => {
    const cfg = resolveCloudinaryConfig({
      CLOUDINARY_URL: '"CLOUDINARY_URL=cloudinary://123456789:mySecretKey@dmycloud99"',
    });
    assert.equal(cfg.configured, true);
    assert.equal(cfg.cloudName, "dmycloud99");
    assert.equal(cfg.apiKey, "123456789");
    assert.equal(cfg.apiSecret, "mySecretKey");
    assert.equal(cfg.hasPlaceholders, false);

    const status = getCloudinaryStatus({
      CLOUDINARY_URL: "CLOUDINARY_URL=cloudinary://123456789:mySecretKey@dmycloud99",
    });
    assert.equal(status.cloudName, "dmycloud99");
    assert.equal(status.apiKeyMasked, "123***89");
    assert.equal(status.apiSecret, undefined);
  });

  it("detects unreplaced <your_api_secret> placeholders and returns clear diagnostics", () => {
    const cfg = resolveCloudinaryConfig({
      CLOUDINARY_URL: "cloudinary://123456:<your_api_secret>@dmycloud99",
    });
    assert.equal(cfg.hasPlaceholders, true);
    assert.ok(diagnoseCloudinaryError("", cfg).includes("placeholder"));
    assert.ok(diagnoseCloudinaryError({ message: "Invalid Signature" }, {}).includes("API Secret"));
  });
});

describe("Unit 14: SEO & AI Search (GEO/AEO) JSON-LD Builders (lib/seo.js)", () => {
  it("builds valid Organization, LocalBusiness, WebSite SearchAction & Custom Service schemas", () => {
    const [org, web] = buildOrganizationAndWebsiteLd({
      settings: { storeName: "Metal Canvas", email: "hello@metalcanvas.me", city: "Lahore, Pakistan" },
      baseUrl: "https://www.metalcanvas.me",
    });
    assert.ok(org["@type"].includes("HomeGoodsStore"));
    assert.equal(org.currenciesAccepted, "PKR");
    assert.ok(!org.paymentAccepted.includes("JazzCash"));
    assert.equal(web.potentialAction["@type"], "SearchAction");
    assert.ok(web.potentialAction.target.includes("/shop?q="));

    const svc = buildCustomServiceLd({ settings: {}, baseUrl: "https://www.metalcanvas.me" });
    assert.equal(svc["@type"], "Service");
    assert.ok(svc.hasOfferCatalog.itemListElement.length >= 6);
  });

  it("builds valid Product Offer, AggregateRating, FAQPage & BreadcrumbList schemas", () => {
    const prodLd = buildProductLd({
      product: {
        id: 7,
        name: "Steel Floating Shelf",
        slug: "steel-floating-shelf",
        description: "Heavy gauge floating steel and walnut shelf",
        price: 11500,
        stock: 8,
        image: "/images/metal_shelf.jpg",
        material: "Steel & Walnut",
        category: { name: "Decorative Shelves" },
      },
      variants: [
        { label: "24 in", price: 8900, stock: 5 },
        { label: "36 in", price: 11500, stock: 3 },
      ],
      reviews: [{ name: "Ali", rating: 5, comment: "Amazing build quality!" }],
      settings: { storeName: "Metal Canvas", freeShippingThreshold: 10000, shippingFee: 250 },
      baseUrl: "https://www.metalcanvas.me",
    });
    assert.equal(prodLd["@type"], "Product");
    assert.equal(prodLd.offers["@type"], "AggregateOffer");
    assert.equal(prodLd.offers.priceCurrency, "PKR");
    assert.equal(prodLd.offers.lowPrice, 8900);
    assert.equal(prodLd.offers.highPrice, 11500);
    assert.equal(prodLd.aggregateRating.ratingValue, 5);

    const faqLd = buildFaqLd([{ q: "Do shelves rust?", a: "No, powder coated." }]);
    assert.equal(faqLd["@type"], "FAQPage");
    assert.equal(faqLd.mainEntity.length, 1);

    const bc = buildBreadcrumbLd([{ name: "Home", path: "/" }, { name: "Shop", path: "/shop" }], "https://www.metalcanvas.me");
    assert.equal(bc.itemListElement[1].item, "https://www.metalcanvas.me/shop");
  });
});

describe("Unit 15: Neon Pooled -> Direct Migration URL Derivation (lib/db-url.js)", () => {
  it("strips Neon -pooler suffix automatically when DATABASE_URL_UNPOOLED is not set", () => {
    const direct = resolveDirectMigrationUrl({
      DATABASE_URL: "postgresql://user:pass@ep-demo-1234-pooler.c-3.eu-west-2.aws.neon.tech/neondb?sslmode=require",
    });
    assert.equal(direct, "postgresql://user:pass@ep-demo-1234.c-3.eu-west-2.aws.neon.tech/neondb?sslmode=require");
  });

  it("prefers explicit DATABASE_URL_UNPOOLED and leaves non-Neon URLs untouched", () => {
    const explicit = resolveDirectMigrationUrl({
      DATABASE_URL: "postgresql://u:p@ep-x-pooler.us-east-2.aws.neon.tech/db",
      DATABASE_URL_UNPOOLED: "postgresql://u:p@ep-x.us-east-2.aws.neon.tech/db?sslmode=require",
    });
    assert.equal(explicit, "postgresql://u:p@ep-x.us-east-2.aws.neon.tech/db?sslmode=require");

    const local = resolveDirectMigrationUrl({
      DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/metalcanvas",
    });
    assert.equal(local, "postgresql://postgres:postgres@localhost:5432/metalcanvas");
  });
});

describe("Unit 16: Production Performance (WebP/AVIF) & Idempotency Keys", () => {
  it("optimizes Cloudinary URLs to f_auto,q_auto WebP/AVIF without altering local paths", () => {
    const raw = "https://res.cloudinary.com/demo/image/upload/v1700000/metal-canvas/products/shelf.jpg";
    const opt = optimizeImageUrl(raw, 640);
    assert.equal(opt, "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_640/v1700000/metal-canvas/products/shelf.jpg");
    // Idempotent — calling twice does not double-insert transforms
    assert.equal(optimizeImageUrl(opt, 640), opt);
    assert.equal(optimizeImageUrl("/images/metal_shelf.jpg", 640), "/images/metal_shelf.jpg");
  });

  it("generates unique client idempotency keys to prevent double orders", () => {
    const a = makeIdempotencyKey("order");
    const b = makeIdempotencyKey("order");
    assert.ok(a.startsWith("order-") && a.length >= 16);
    assert.notEqual(a, b);
  });
});

describe("Unit 17: Checkout Bank Payment Receipt & Card Inputs Regression Guard", () => {
  it("scopes .pay-option CSS sizing to radio/checkbox only and keeps #co-pay-receipt outside radio <label>", () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), "app/globals.css"), "utf8");
    assert.ok(
      !/\.pay-option\s+input\s*\{/.test(css),
      "Unscoped .pay-option input {} breaks form inputs (#co-pay-receipt and card fields) by forcing 18x18px"
    );
    assert.ok(
      css.includes('.pay-option input[type="radio"]'),
      "Expected .pay-option radio rule to be scoped to input[type=\"radio\"]"
    );

    const checkout = fs.readFileSync(path.resolve(process.cwd(), "app/checkout/CheckoutForm.js"), "utf8");
    assert.ok(
      checkout.includes('className="pay-option-head"') && checkout.includes('className="pay-option-body"'),
      "CheckoutForm must separate clickable radio header (.pay-option-head) from editable inputs (.pay-option-body)"
    );
    assert.ok(
      checkout.includes('id="co-pay-receipt"') && !checkout.includes('id="co-payref"'),
      "CheckoutForm must render mandatory #co-pay-receipt upload input and NOT the removed #co-payref input"
    );
  });
});

describe("Unit 18: Product Multi-Photo Gallery Visibility & Optimization Guard", () => {
  it("keeps sticky positioning on .pdp-gallery (never .pdp-media) and optimizes gallery thumbnails", () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), "app/globals.css"), "utf8");
    const pdpMediaBlock = css.match(/\.pdp-media\s*\{[^}]*\}/)?.[0] || "";
    assert.ok(
      !pdpMediaBlock.includes("position: sticky"),
      ".pdp-media must NOT be position: sticky because it slides on top of .pdp-thumbs and hides extra photos"
    );
    const pdpGalleryBlock = css.match(/\.pdp-gallery\s*\{[^}]*\}/)?.[0] || "";
    assert.ok(pdpGalleryBlock.includes("position: sticky"), ".pdp-gallery should own sticky positioning");

    const pdp = fs.readFileSync(path.resolve(process.cwd(), "components/ProductDetailClient.js"), "utf8");
    assert.ok(
      pdp.includes("optimizeImageUrl(src, 220)") && pdp.includes("pdp-nav-next") && pdp.includes("pdp-thumb-num"),
      "ProductDetailClient must optimize gallery thumbnails and render Prev/Next navigation + numbered thumbnails"
    );

    const card = fs.readFileSync(path.resolve(process.cwd(), "components/ProductCard.js"), "utf8");
    assert.ok(
      card.includes("parseProductImages") && card.includes("product-photo-count"),
      "ProductCard must parse extra gallery photos and show multi-photo count/preview"
    );
  });
});

describe("Unit 19: 1-Click Buy Now Visibility Guard (Saved Card Only)", () => {
  it("shows 1-Click Buy Now only when user has a saved card while guiding standard shoppers through Add to Cart -> Cart -> Checkout", () => {
    const pdp = fs.readFileSync(path.resolve(process.cwd(), "components/ProductDetailClient.js"), "utf8");
    assert.ok(
      pdp.includes("const hasSavedCard = Boolean(expressProfile?.defaultCard)"),
      "ProductDetailClient must gate 1-Click Buy on saved card presence"
    );
    assert.ok(
      pdp.includes("hasSavedCard && !soldOut") && pdp.includes('id="pdp-view-cart"') && pdp.includes("openDrawer"),
      "Standard shoppers add to cart and proceed via Cart drawer/page to Checkout; 1-Click Buy renders only for saved-card users"
    );
    assert.ok(
      pdp.includes("showExpressModal && hasSavedCard"),
      "Express 1-click modal must only render when user has a saved card"
    );
  });
});

describe("Unit 20: Automatic First-Order Coupons & Free Shipping Engine (lib/store.js)", () => {
  const sampleCoupons = [
    { code: "WELCOME10", type: "PERCENT", value: 10, minOrder: 3000, maxUses: 500, usedCount: 5, active: true, autoApply: true, firstOrderOnly: true },
    { code: "FREESHIP", type: "FREE_SHIPPING", value: 0, minOrder: 1500, maxUses: null, usedCount: 0, active: true, autoApply: true, firstOrderOnly: false },
    { code: "MANUAL20", type: "PERCENT", value: 20, minOrder: 1000, maxUses: null, usedCount: 0, active: true, autoApply: false, firstOrderOnly: false },
    { code: "EXPIRED15", type: "PERCENT", value: 15, minOrder: 0, maxUses: null, usedCount: 0, active: true, autoApply: true, firstOrderOnly: false, expiresAt: "2020-01-01T00:00:00.000Z" },
  ];

  it("auto-applies WELCOME10 for first-time buyers when subtotal meets minOrder and picks highest savings", () => {
    const res = pickBestAutoCoupon(sampleCoupons, {
      subtotal: 6000,
      isFirstOrder: true,
      shippingFee: 250,
      freeShippingThreshold: 10000,
    });
    assert.equal(res.best?.code, "WELCOME10");
    assert.equal(res.best?.discount, 600);
    assert.equal(res.best?.freeShipping, false);
    assert.equal(formatCouponLabel(res.best), "10% off");
  });

  it("auto-applies FREESHIP when below WELCOME10 minOrder and surfaces WELCOME10 nextUnlock nudge", () => {
    const res = pickBestAutoCoupon(sampleCoupons, {
      subtotal: 2000,
      isFirstOrder: true,
      shippingFee: 250,
      freeShippingThreshold: 10000,
    });
    assert.equal(res.best?.code, "FREESHIP");
    assert.equal(res.best?.freeShipping, true);
    assert.equal(res.best?.shippingSaved, 250);
    assert.equal(res.nextUnlock?.code, "WELCOME10");
    assert.equal(res.nextUnlock?.amountNeeded, 1000);
    assert.equal(formatCouponLabel(res.best), "Free delivery");
  });

  it("excludes firstOrderOnly coupons for returning customers and skips manual/expired/zero-savings offers", () => {
    const returning = pickBestAutoCoupon(sampleCoupons, {
      subtotal: 6000,
      isFirstOrder: false,
      shippingFee: 250,
      freeShippingThreshold: 10000,
    });
    assert.equal(returning.best?.code, "FREESHIP");
    assert.equal(returning.best?.freeShipping, true);

    const highReturning = pickBestAutoCoupon(sampleCoupons, {
      subtotal: 12000,
      isFirstOrder: false,
      shippingFee: 250,
      freeShippingThreshold: 10000,
    });
    assert.equal(highReturning.best, null);

    const benefit = computeCouponBenefit(sampleCoupons[1], 4000, { shippingFee: 250, freeShippingThreshold: 10000 });
    assert.deepEqual(benefit, { discount: 0, freeShipping: true, shippingSaved: 250, totalSavings: 250 });
  });
});

describe("Unit 21: Multi-Account Coupon Anti-Abuse Guard (lib/coupon-guard-core.js)", () => {
  it("canonicalizes Gmail dots, googlemail.com, and +alias tricks to the same identity", () => {
    assert.equal(canonicalizeEmail("H.a.m.z.a+welcome2@googlemail.com"), "hamza@gmail.com");
    assert.equal(canonicalizeEmail("hamza+shop1@gmail.com"), "hamza@gmail.com");
    assert.equal(canonicalizeEmail("hamza@gmail.com"), "hamza@gmail.com");
    assert.equal(canonicalizeEmail("ali.khan+promo@outlook.com"), "ali.khan@outlook.com");
  });

  it("normalizes Pakistani street addresses so reworded addresses still match the same house", () => {
    const a = normalizeDeliveryAddress("House # 14-B, St. 5, Blk C, Model Town", "Lahore", "Punjab");
    const b = normalizeDeliveryAddress("H.No 14 B Street 5 Block C Model Town", "lahore", "Punjab");
    const c = normalizeDeliveryAddress("House 99, Phase 6, DHA", "Lahore", "Punjab");
    assert.equal(a, b);
    assert.notEqual(a, c);
  });

  it("produces matching phone, address, card, and device hashes even when buyer creates a different email", () => {
    const secret = "test-anti-abuse-secret";
    const did = createDeviceId();
    const account1 = buildAntiAbuseFingerprints(
      {
        email: "buyer1@gmail.com",
        phone: "0300-1234567",
        address: "House # 14-B, St. 5, Model Town",
        city: "Lahore",
        province: "Punjab",
        deviceId: did,
        cardMeta: { brand: "Visa", last4: "4242", expMonth: 8, expYear: 2028 },
        ip: "182.185.10.22",
      },
      secret
    );
    const fakeAccount2 = buildAntiAbuseFingerprints(
      {
        email: "totallynewfake99@yahoo.com",
        phone: "+92 300 1234567",
        address: "h 14 b street 5 model town",
        city: "Lahore",
        province: "Punjab",
        deviceId: did,
        cardMeta: { brand: "VISA", last4: "4242", expMonth: "08", expYear: "2028" },
        ip: "182.185.10.22",
      },
      secret
    );
    assert.notEqual(account1.emailHash, fakeAccount2.emailHash);
    assert.equal(account1.phoneHash, fakeAccount2.phoneHash);
    assert.equal(account1.addressHash, fakeAccount2.addressHash);
    assert.equal(account1.deviceHash, fakeAccount2.deviceHash);
    assert.equal(account1.cardHash, fakeAccount2.cardHash);
    assert.equal(account1.ipHash, fakeAccount2.ipHash);
  });

  it("signs and verifies HttpOnly mc_did device cookies and rejects forged cookies", () => {
    const secret = "test-anti-abuse-secret";
    const id = createDeviceId();
    const signed = signDeviceId(id, secret);
    assert.equal(verifyDeviceCookie(signed, secret), id);
    assert.equal(verifyDeviceCookie(`${id}.00000000000000000000000000000000`, secret), "");
    assert.equal(verifyDeviceCookie("forged-value", secret), "");
  });
});

describe("Unit 22: Verified-Buyer-Only Product Reviews Guard (lib/reviews-core.js)", () => {
  it("allows reviews ONLY for logged-in buyers with a confirmed/shipped/delivered order and 1 review per product", () => {
    assert.deepEqual(VERIFIED_REVIEW_ORDER_STATUSES, ["CONFIRMED", "SHIPPED", "DELIVERED"]);
    assert.equal(VERIFIED_REVIEW_ORDER_STATUSES.includes("PENDING"), false);
    assert.equal(VERIFIED_REVIEW_ORDER_STATUSES.includes("CANCELLED"), false);

    const guest = classifyReviewEligibility({ loggedIn: false });
    assert.equal(guest.canReview, false);
    assert.equal(guest.status, "login_required");
    assert.equal(guest.httpStatus, 401);

    const nonBuyer = classifyReviewEligibility({ loggedIn: true, hasVerifiedOrder: false, hasPendingOrder: false });
    assert.equal(nonBuyer.canReview, false);
    assert.equal(nonBuyer.status, "not_purchased");
    assert.equal(nonBuyer.httpStatus, 403);

    const pendingBuyer = classifyReviewEligibility({ loggedIn: true, hasVerifiedOrder: false, hasPendingOrder: true });
    assert.equal(pendingBuyer.canReview, false);
    assert.equal(pendingBuyer.status, "order_pending");
    assert.equal(pendingBuyer.httpStatus, 403);

    const repeatReviewer = classifyReviewEligibility({ loggedIn: true, hasVerifiedOrder: true, hasExistingReview: true });
    assert.equal(repeatReviewer.canReview, false);
    assert.equal(repeatReviewer.status, "already_reviewed");
    assert.equal(repeatReviewer.httpStatus, 409);

    const verifiedBuyer = classifyReviewEligibility({ loggedIn: true, hasVerifiedOrder: true, hasExistingReview: false });
    assert.equal(verifiedBuyer.canReview, true);
    assert.equal(verifiedBuyer.status, "eligible");
    assert.equal(verifiedBuyer.httpStatus, 200);
  });
});

describe("Unit 23: Colour & Variant Photo Picker Engine (lib/store.js)", () => {
  it("preserves safe variant image URLs and strips unsafe XSS URLs", () => {
    const parsed = parseProductVariants(
      JSON.stringify([
        { label: "Walnut Brown", finish: "Walnut", price: 6500, stock: 5, image: "https://res.cloudinary.com/demo/image/upload/v1/walnut.png" },
        { label: "Matte Black", finish: "Black", price: 6500, stock: 4, image: "javascript:alert(1)" },
      ])
    );
    assert.equal(parsed[0].image, "https://res.cloudinary.com/demo/image/upload/v1/walnut.png");
    assert.equal(parsed[1].image, null);
  });

  it("builds variant options ONLY when explicit variants exist and returns none for multi-photo or single-photo items without variants", () => {
    const withVariants = buildProductColorOptions({
      image: "/images/a.jpg",
      images: JSON.stringify(["/images/b.jpg"]),
      price: 5000,
      stock: 10,
      variants: JSON.stringify([
        { label: "Matte Black", finish: "Black", price: 5000, stock: 5, image: "/images/a.jpg" },
        { label: "Brushed Gold", finish: "Gold", price: 5500, stock: 3, image: "/images/b.jpg" },
      ]),
    });
    assert.equal(withVariants.mode, "variants");
    assert.equal(withVariants.options.length, 2);
    assert.equal(withVariants.options[1].image, "/images/b.jpg");

    const multiPhoto = buildProductColorOptions({
      image: "/images/main.jpg",
      images: JSON.stringify(["/images/angle2.jpg", "/images/angle3.jpg"]),
      price: 4500,
      stock: 8,
      variants: "[]",
    });
    assert.equal(multiPhoto.mode, "none");
    assert.equal(multiPhoto.options.length, 0);

    const single = buildProductColorOptions({ image: "/images/only.jpg", images: "[]", price: 3000, stock: 2, variants: "[]" });
    assert.equal(single.mode, "none");
    assert.equal(single.options.length, 0);
  });
});

describe("Unit 24: Mobile Responsive Viewport & Zero Horizontal Overflow Guard", () => {
  it("exports explicit mobile viewport in layout.js and enforces overflow-x: clip + grid min-width: 0", () => {
    const layout = fs.readFileSync(path.resolve(process.cwd(), "app/layout.js"), "utf8");
    assert.ok(
      layout.includes("export const viewport") && layout.includes('width: "device-width"') && layout.includes("initialScale: 1"),
      "app/layout.js must export explicit mobile viewport config"
    );

    const css = fs.readFileSync(path.resolve(process.cwd(), "app/globals.css"), "utf8");
    assert.ok(css.includes("overflow-x: clip;"), "globals.css must prevent horizontal blow-out with overflow-x: clip");
    assert.ok(css.includes("grid-template-columns: minmax(0, 1fr);"), "Mobile grids must use minmax(0, 1fr) to prevent stretching");
    assert.ok(
      css.lastIndexOf(".pdp-gallery") > css.indexOf(".pdp-gallery {\n  position: sticky;"),
      "Mobile .pdp-gallery position: static reset must appear after sticky declaration"
    );
  });
});

describe("Unit 25: Automatic Admin Email & Password Sync (lib/admin-sync-core.js)", () => {
  function makeMockDb(seedUsers = []) {
    const users = seedUsers.map((u) => ({
      _count: { orders: 0, reviews: 0, customRequests: 0, savedCards: 0 },
      ...u,
    }));
    let nextId = Math.max(0, ...users.map((u) => u.id)) + 1;
    const matchesWhere = (u, where) => {
      if (!where) return true;
      if (where.role && u.role !== where.role) return false;
      if (where.name && u.name !== where.name) return false;
      if (where.OR) return where.OR.some((clause) => matchesWhere(u, clause));
      return true;
    };
    return {
      users,
      user: {
        async findUnique({ where }) {
          return users.find((u) => (where.email ? u.email === where.email : u.id === where.id)) || null;
        },
        async findMany({ where }) {
          return users.filter((u) => matchesWhere(u, where)).sort((a, b) => a.id - b.id);
        },
        async update({ where, data }) {
          const u = users.find((x) => x.id === where.id);
          Object.assign(u, data);
          return u;
        },
        async delete({ where }) {
          const idx = users.findIndex((x) => x.id === where.id);
          if (idx === -1) throw new Error("Not found");
          const [removed] = users.splice(idx, 1);
          return removed;
        },
        async create({ data }) {
          const created = {
            id: nextId++,
            _count: { orders: 0, reviews: 0, customRequests: 0, savedCards: 0 },
            ...data,
          };
          users.push(created);
          return created;
        },
      },
    };
  }

  it("renames the existing admin email when ADMIN_EMAIL changes so the old email can no longer log in", async () => {
    const db = makeMockDb([
      { id: 1, name: "Metal Canvas Admin", email: "oldadmin@gmail.com", password: "oldhash", role: "ADMIN" },
    ]);
    const res = await syncAdminAccount(db, {
      ADMIN_EMAIL: "  NewAdmin@gmail.com ",
      ADMIN_PASSWORD: "NewStrongPassword123",
    });
    assert.equal(res.synced, true);
    assert.equal(res.action, "renamed");
    assert.equal(res.previousEmail, "oldadmin@gmail.com");
    assert.equal(res.email, "newadmin@gmail.com");
    assert.equal(await db.user.findUnique({ where: { email: "oldadmin@gmail.com" } }), null);
    const updated = await db.user.findUnique({ where: { email: "newadmin@gmail.com" } });
    assert.equal(updated.role, "ADMIN");
  });

  it("deletes empty displaced/previously-demoted old admin accounts and locks password if old admin has order history", async () => {
    const bcrypt = await import("bcryptjs");
    const oldPassHash = await bcrypt.hash("OldAdminPass123", 10);
    const db = makeMockDb([
      // Previously demoted empty old admin account (exact state from legacy deploy)
      {
        id: 1,
        name: "Metal Canvas Admin",
        email: "old-empty@gmail.com",
        password: oldPassHash,
        role: "CUSTOMER",
        _count: { orders: 0, reviews: 0, customRequests: 0, savedCards: 0 },
      },
      // Old admin account that also placed 1 customer order (must preserve FK, demote to USER, lock old password)
      {
        id: 2,
        name: "Metal Canvas Admin",
        email: "old-with-orders@gmail.com",
        password: oldPassHash,
        role: "ADMIN",
        _count: { orders: 1, reviews: 0, customRequests: 0, savedCards: 0 },
      },
      // Target new admin email already exists in DB
      {
        id: 3,
        name: "Hamza",
        email: "hamza@gmail.com",
        password: "h2",
        role: "USER",
        _count: { orders: 0, reviews: 0, customRequests: 0, savedCards: 0 },
      },
    ]);

    const res = await syncAdminAccount(db, {
      ADMIN_EMAIL: "hamza@gmail.com",
      ADMIN_PASSWORD: "MyNewPass!99",
    });
    assert.equal(res.synced, true);
    assert.equal(res.action, "promoted_and_revoked_old");
    assert.equal(res.deletedCount, 1);
    assert.equal(res.demotedCount, 1);
    assert.equal((await db.user.findUnique({ where: { email: "hamza@gmail.com" } })).role, "ADMIN");
    // Empty old admin row is completely deleted so it cannot log in at all
    assert.equal(await db.user.findUnique({ where: { email: "old-empty@gmail.com" } }), null);
    // Old admin with order history is demoted to USER, renamed, and old password no longer works
    const kept = await db.user.findUnique({ where: { email: "old-with-orders@gmail.com" } });
    assert.equal(kept.role, "USER");
    assert.equal(kept.name, "Former Admin");
    assert.equal(await bcrypt.compare("OldAdminPass123", kept.password), false);
    assert.equal(resolveConfiguredAdmin({}).configured, false);
  });
});

describe("Unit 26: Shop On-Demand Filter & Sort Drawer Guard", () => {
  it("keeps price and sort controls collapsed inside the Filter & Sort button/drawer instead of open on /shop", () => {
    const shopPage = fs.readFileSync(path.resolve(process.cwd(), "app/shop/page.js"), "utf8");
    assert.ok(
      !shopPage.includes('name="minPrice"') && !shopPage.includes('id="shop-sort"'),
      "app/shop/page.js must not render always-open price or sort forms on the main screen"
    );

    const toolbar = fs.readFileSync(path.resolve(process.cwd(), "components/ShopToolbar.js"), "utf8");
    assert.ok(
      toolbar.includes('id="shop-filter-btn"') &&
        toolbar.includes('id="shop-filter-drawer"') &&
        toolbar.includes('"oldest"') &&
        toolbar.includes('name="minPrice"'),
      "ShopToolbar must provide the on-demand Filter & Sort button/drawer containing Sort (newest/oldest/price), Price range, and In-stock filters"
    );
  });
});

describe("Unit 27: Admin Sales Date Filter & Multi-Page PDF Report Generator", () => {
  it("resolves lifetime, week, month, year, and custom PKT date ranges accurately", async () => {
    const {
      resolveSalesDateRange,
      buildOrderFilterWhere,
      summarizeSalesOrders,
    } = await import("../lib/sales-report.js");

    // 2026-12-06 08:30 PKT = 2026-12-06T03:30:00.000Z
    const fixedNow = new Date("2026-12-06T03:30:00.000Z");

    const life = resolveSalesDateRange({ range: "lifetime" }, fixedNow);
    assert.equal(life.range, "lifetime");
    assert.equal(life.start, null);
    assert.equal(life.end, null);

    const wk = resolveSalesDateRange({ range: "week" }, fixedNow);
    assert.equal(wk.range, "week");
    assert.equal(wk.from, "2026-11-30");
    assert.equal(wk.to, "2026-12-06");
    assert.equal(wk.start.toISOString(), "2026-11-29T19:00:00.000Z"); // 2026-11-30 00:00 PKT
    assert.equal(wk.end.toISOString(), "2026-12-06T18:59:59.999Z"); // 2026-12-06 23:59:59.999 PKT

    const mo = resolveSalesDateRange({ range: "month" }, fixedNow);
    assert.equal(mo.from, "2026-12-01");
    assert.equal(mo.to, "2026-12-06");
    assert.equal(mo.start.toISOString(), "2026-11-30T19:00:00.000Z");

    const yr = resolveSalesDateRange({ range: "year" }, fixedNow);
    assert.equal(yr.from, "2026-01-01");
    assert.equal(yr.to, "2026-12-06");

    // Reversed custom dates auto-swap safely
    const swapped = resolveSalesDateRange({ range: "custom", from: "2026-12-05", to: "2026-11-01" }, fixedNow);
    assert.equal(swapped.range, "custom");
    assert.equal(swapped.from, "2026-11-01");
    assert.equal(swapped.to, "2026-12-05");

    // Invalid calendar date falls back to lifetime cleanly
    const bad = resolveSalesDateRange({ range: "custom", from: "2026-02-31", to: "nope" }, fixedNow);
    assert.equal(bad.range, "lifetime");

    // Filter where clause excludes removed JAZZCASH method
    const { where } = buildOrderFilterWhere(
      { range: "month", status: "DELIVERED", paymentMethod: "JAZZCASH" },
      fixedNow
    );
    assert.equal(where.status, "DELIVERED");
    assert.equal(where.paymentMethod, undefined);
    assert.ok(where.createdAt.gte instanceof Date && where.createdAt.lte instanceof Date);

    // Sales aggregation excludes cancelled orders from revenue & units
    const summary = summarizeSalesOrders([
      {
        id: 1,
        orderNo: "MC-1001",
        status: "DELIVERED",
        paymentStatus: "PAID",
        paymentMethod: "CARD",
        subtotal: 10000,
        discount: 1000,
        shipping: 0,
        total: 9000,
        email: "a@example.com",
        createdAt: "2026-12-05T10:00:00.000Z",
        items: [{ productId: 1, name: "Brass Arch Shelf", price: 5000, quantity: 2 }],
      },
      {
        id: 2,
        orderNo: "MC-1002",
        status: "PENDING",
        paymentStatus: "UNPAID",
        paymentMethod: "COD",
        subtotal: 4000,
        discount: 0,
        shipping: 250,
        total: 4250,
        email: "b@example.com",
        createdAt: "2026-12-06T02:00:00.000Z",
        items: [{ productId: 2, name: "Geometric Wall Art", price: 4000, quantity: 1 }],
      },
      {
        id: 3,
        orderNo: "MC-1003",
        status: "CANCELLED",
        paymentStatus: "UNPAID",
        paymentMethod: "COD",
        subtotal: 8000,
        discount: 0,
        shipping: 0,
        total: 8000,
        email: "c@example.com",
        createdAt: "2026-12-06T03:00:00.000Z",
        items: [{ productId: 1, name: "Brass Arch Shelf", price: 8000, quantity: 1 }],
      },
    ]);
    assert.equal(summary.totalOrders, 3);
    assert.equal(summary.activeOrders, 2);
    assert.equal(summary.cancelledOrders, 1);
    assert.equal(summary.grossSales, 13250);
    assert.equal(summary.paidRevenue, 9000);
    assert.equal(summary.discountSum, 1000);
    assert.equal(summary.shippingSum, 250);
    assert.equal(summary.unitsSold, 3);
    assert.equal(summary.topProducts[0].name, "Brass Arch Shelf");
    assert.equal(summary.topProducts[0].units, 2);
  });

  it("generates a structurally valid multi-page PDF 1.4 Buffer with exact xref byte offsets", async () => {
    const zlib = await import("node:zlib");
    const { resolveSalesDateRange, summarizeSalesOrders } = await import("../lib/sales-report.js");
    const { generateSalesReportPdf } = await import("../lib/sales-pdf.js");

    const period = resolveSalesDateRange(
      { range: "custom", from: "2026-11-01", to: "2026-12-06" },
      new Date("2026-12-06T03:30:00.000Z")
    );
    const mockOrders = Array.from({ length: 42 }, (_, i) => ({
      id: i + 1,
      orderNo: `MC-2026-${String(i + 1).padStart(3, "0")}`,
      name: `Customer (${i + 1}) \\ "Test" — Lahore`,
      city: "Lahore",
      phone: "03001234567",
      email: `buyer${i + 1}@example.com`,
      paymentMethod: ["CARD", "COD", "BANK"][i % 3],
      paymentStatus: i % 2 === 0 ? "PAID" : "UNPAID",
      status: i === 41 ? "CANCELLED" : "DELIVERED",
      subtotal: 6000,
      discount: i % 3 === 0 ? 500 : 0,
      shipping: 250,
      total: i % 3 === 0 ? 5750 : 6250,
      createdAt: new Date("2026-12-05T10:00:00.000Z"),
      items: [{ productId: (i % 3) + 1, name: `Metal Shelf #${(i % 3) + 1}`, price: 6000, quantity: 1 }],
    }));

    const summary = summarizeSalesOrders(mockOrders);
    const pdfBuf = generateSalesReportPdf({
      period,
      filters: {},
      summary,
      orders: mockOrders,
      generatedAt: new Date("2026-12-06T03:30:00.000Z"),
    });

    assert.ok(Buffer.isBuffer(pdfBuf) && pdfBuf.length > 2000, "PDF buffer must be non-empty");
    const latin = pdfBuf.toString("latin1");
    assert.ok(latin.startsWith("%PDF-1.4\n"), "Must start with %PDF-1.4 header");
    assert.ok(latin.trimEnd().endsWith("%%EOF"), "Must end with %%EOF");

    // Verify startxref points directly at the xref table and every object offset matches exact byte index
    const sxMatch = /startxref\n(\d+)\n%%EOF/.exec(latin);
    assert.ok(sxMatch, "Missing startxref pointer");
    const xrefOffset = Number(sxMatch[1]);
    assert.equal(latin.slice(xrefOffset, xrefOffset + 4), "xref", "startxref must point to 'xref'");

    const xrefSection = latin.slice(xrefOffset);
    const entryMatches = [...xrefSection.matchAll(/^(\d{10}) 00000 n $/gm)];
    assert.ok(entryMatches.length >= 9, "Expected multiple pages & PDF objects");
    entryMatches.forEach((m, idx) => {
      const objId = idx + 1;
      const off = Number(m[1]);
      assert.equal(
        latin.slice(off, off + `${objId} 0 obj\n`.length),
        `${objId} 0 obj\n`,
        `Object ${objId} xref byte offset ${off} mismatch`
      );
    });

    // Decompress all FlateDecode streams and confirm multi-page pagination & real data rendered
    const streams = [];
    let pos = 0;
    while (true) {
      const sIdx = pdfBuf.indexOf(Buffer.from("stream\n", "latin1"), pos);
      if (sIdx === -1) break;
      const eIdx = pdfBuf.indexOf(Buffer.from("\nendstream", "latin1"), sIdx + 7);
      assert.ok(eIdx > sIdx, "Malformed PDF stream bounds");
      const inflated = zlib.inflateSync(pdfBuf.subarray(sIdx + 7, eIdx)).toString("latin1");
      streams.push(inflated);
      pos = eIdx + 10;
    }
    assert.ok(streams.length >= 2, `Expected multi-page PDF for 42 orders, got ${streams.length} page(s)`);
    const allText = streams.join("\n");
    assert.ok(allText.includes("METAL CANVAS"), "PDF must include store brand title");
    assert.ok(allText.includes("MC-2026-001") && allText.includes("MC-2026-042"), "PDF must include all filtered orders");
    assert.ok(allText.includes(`Page 1 of ${streams.length}`) && allText.includes(`Page ${streams.length} of ${streams.length}`));

    // Empty orders report must also produce a clean 1-page PDF
    const emptyPdf = generateSalesReportPdf({
      period,
      filters: {},
      summary: summarizeSalesOrders([]),
      orders: [],
      generatedAt: new Date("2026-12-06T03:30:00.000Z"),
    });
    assert.ok(emptyPdf.toString("latin1").startsWith("%PDF-1.4\n"));
  });
});

describe("Unit 28: Full Uncropped Product Image Framing Guard", () => {
  it("uses object-fit: contain on PDP gallery, thumbnails, and product cards so product photos never crop/zoom in", () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), "app/globals.css"), "utf8");
    const pdpImgBlock = /\.pdp-media\s+img\s*\{[\s\S]*?\}/.exec(css)?.[0] || "";
    const cardImgBlock = /\.product-media\s+img\s*\{[\s\S]*?\}/.exec(css)?.[0] || "";
    const thumbImgBlock = /\.pdp-thumb\s+img\s*\{[\s\S]*?\}/.exec(css)?.[0] || "";

    assert.ok(pdpImgBlock.includes("object-fit: contain"), ".pdp-media img must use object-fit: contain");
    assert.ok(!pdpImgBlock.includes("object-fit: cover"), ".pdp-media img must NOT crop with object-fit: cover");
    assert.ok(cardImgBlock.includes("object-fit: contain"), ".product-media img must use object-fit: contain");
    assert.ok(thumbImgBlock.includes("object-fit: contain"), ".pdp-thumb img must use object-fit: contain");
  });

  it("constrains .product-media > a to the exact 1:1 card frame so portrait/wide uploads never overflow or appear zoomed-in", () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), "app/globals.css"), "utf8");
    const mediaBoxBlock = /\.product-media\s*\{[\s\S]*?\}/.exec(css)?.[0] || "";
    const mediaLinkBlock = /\.product-media\s*>\s*a\s*\{[\s\S]*?\}/.exec(css)?.[0] || "";
    const cardImgBlock = /\.product-media\s+img\s*\{[\s\S]*?\}/.exec(css)?.[0] || "";
    const hoverImgBlock = /\.product-card:hover\s+\.product-media\s+img\s*\{[\s\S]*?\}/.exec(css)?.[0] || "";
    const previewImgBlock = /\.image-preview\s+img\s*\{[\s\S]*?\}/.exec(css)?.[0] || "";
    const cartImgBlock = /\.cart-line\s+img\s*\{[\s\S]*?\}/.exec(css)?.[0] || "";
    const tableThumbBlock = /\.table\s+\.thumb\s*\{[\s\S]*?\}/.exec(css)?.[0] || "";

    assert.ok(mediaBoxBlock.includes("width: 100%") && mediaBoxBlock.includes("flex-shrink: 0"), ".product-media must lock width and flex-shrink");
    assert.ok(
      mediaLinkBlock.includes("position: absolute") &&
        mediaLinkBlock.includes("inset: 0") &&
        mediaLinkBlock.includes("width: 100%") &&
        mediaLinkBlock.includes("height: 100%"),
      ".product-media > a must fill the exact .product-media frame via position: absolute; inset: 0; width: 100%; height: 100% so child img height: 100% is definite"
    );
    assert.ok(
      cardImgBlock.includes("max-width: 100%") && cardImgBlock.includes("max-height: 100%"),
      ".product-media img must clamp max-width and max-height to 100%"
    );
    assert.ok(!hoverImgBlock.includes("scale("), "Hovering a product card must not scale/zoom-clip the product photo");
    assert.ok(previewImgBlock.includes("object-fit: contain"), "Admin .image-preview img must use object-fit: contain");
    assert.ok(cartImgBlock.includes("object-fit: contain"), ".cart-line img must use object-fit: contain");
    assert.ok(tableThumbBlock.includes("object-fit: contain"), "Admin .table .thumb must use object-fit: contain");
  });
});

describe("Unit 29: Email OTP Registration Verification & Post-Login Home Redirect", () => {
  it("generates, hashes, and evaluates 6-digit registration OTPs with expiry, cooldown, and brute-force guards", async () => {
    const {
      OTP_MAX_ATTEMPTS,
      OTP_TTL_MS,
      evaluateOtpVerification,
      generateOtpCode,
      getResendCooldownSeconds,
      hashRegistrationOtp,
      verifyRegistrationOtpHash,
    } = await import("../lib/registration-otp-core.js");

    const secret = "unit-test-otp-secret";
    const code = generateOtpCode();
    assert.match(code, /^\d{6}$/, "OTP must be strictly 6 numeric digits");

    const hash = hashRegistrationOtp("Ali@Example.com", code, secret);
    assert.equal(verifyRegistrationOtpHash("ali@example.com", code, hash, secret), true);
    assert.equal(verifyRegistrationOtpHash("other@example.com", code, hash, secret), false);
    assert.equal(verifyRegistrationOtpHash("ali@example.com", "000000", hash, secret), false);

    const now = new Date("2026-12-06T05:00:00.000Z");
    const pending = {
      email: "ali@example.com",
      codeHash: hash,
      attempts: 0,
      expiresAt: new Date(now.getTime() + OTP_TTL_MS),
      lastSentAt: now,
    };

    // Valid code passes
    assert.equal(evaluateOtpVerification(pending, code, secret, now).ok, true);
    // Formatting spaces allowed
    assert.equal(evaluateOtpVerification(pending, `${code.slice(0, 3)} ${code.slice(3)}`, secret, now).ok, true);

    // Non-6-digit code fails cleanly without incrementing attempts
    const badFmt = evaluateOtpVerification(pending, "12a", secret, now);
    assert.equal(badFmt.ok, false);
    assert.equal(badFmt.status, 400);
    assert.equal(badFmt.incrementAttempt, false);

    // Wrong code increments attempt counter
    const wrong = evaluateOtpVerification(pending, code === "111111" ? "222222" : "111111", secret, now);
    assert.equal(wrong.ok, false);
    assert.equal(wrong.status, 400);
    assert.equal(wrong.incrementAttempt, true);
    assert.equal(wrong.remainingAttempts, OTP_MAX_ATTEMPTS - 1);

    // 5th wrong attempt invalidates pending OTP
    const locked = evaluateOtpVerification(
      { ...pending, attempts: OTP_MAX_ATTEMPTS - 1 },
      code === "111111" ? "222222" : "111111",
      secret,
      now
    );
    assert.equal(locked.ok, false);
    assert.equal(locked.status, 429);
    assert.equal(locked.shouldInvalidate, true);

    // Expired code returns 410 and invalidates
    const expired = evaluateOtpVerification(pending, code, secret, new Date(now.getTime() + OTP_TTL_MS + 1000));
    assert.equal(expired.ok, false);
    assert.equal(expired.status, 410);
    assert.equal(expired.shouldInvalidate, true);

    // 45-second resend cooldown
    assert.equal(getResendCooldownSeconds(now, new Date(now.getTime() + 10_000)), 35);
    assert.equal(getResendCooldownSeconds(now, new Date(now.getTime() + 50_000)), 0);
  });

  it("never auto-logs in during registration/verification and redirects normal login to the main page (/)", () => {
    const regRoute = fs.readFileSync(path.resolve(process.cwd(), "app/api/auth/register/route.js"), "utf8");
    const verifyRoute = fs.readFileSync(path.resolve(process.cwd(), "app/api/auth/register/verify/route.js"), "utf8");
    const loginPage = fs.readFileSync(path.resolve(process.cwd(), "app/login/page.js"), "utf8");
    const authForm = fs.readFileSync(path.resolve(process.cwd(), "components/AuthForm.js"), "utf8");

    assert.ok(!/\bcreateSession\b/.test(regRoute), "POST /api/auth/register must NOT auto-login");
    assert.ok(!/\bcreateSession\b/.test(verifyRoute), "POST /api/auth/register/verify must NOT auto-login");
    assert.ok(verifyRoute.includes("/login?verified=1"), "Verify endpoint must direct user to /login");
    assert.ok(loginPage.includes(': "/"'), "Login page default redirect must be main page '/'");
    assert.ok(!loginPage.includes(': "/account"'), "Login page must not default to /account");
    assert.ok(authForm.includes('next = "/"') && authForm.includes('id="auth-otp"'), "AuthForm must include OTP step and default post-login redirect to '/'");
  });
});

describe("Unit 30: Home Page Horizontal Sub-Category Filter Above Products", () => {
  it("removes the separate Ready Made sub-category card grid and renders horizontal filter pills directly above products", () => {
    const homePage = fs.readFileSync(path.resolve(process.cwd(), "app/page.js"), "utf8");
    const homeCatalog = fs.readFileSync(path.resolve(process.cwd(), "components/HomeCatalogSection.js"), "utf8");

    assert.ok(!homePage.includes("cat-grid"), "Home page must not render the separate cat-grid sub-category cards section");
    assert.ok(homePage.includes("HomeCatalogSection"), "Home page must render HomeCatalogSection right after the two main categories");
    assert.ok(
      homeCatalog.includes('id="home-subcat-bar"') &&
        homeCatalog.includes('className="shop-cat-bar"') &&
        homeCatalog.includes('id="home-cat-all"'),
      "HomeCatalogSection must render horizontal sub-category filter pills directly above the product grid"
    );
  });
});

describe("Unit 31: Admin Page Customizer — Login & Register Controls", () => {
  it("merges custom login/register photos & quotes cleanly and exposes the Login & Register tab", () => {
    const merged = mergeSiteContent({
      authPages: {
        loginImage: "https://res.cloudinary.com/demo/image/upload/v1/login-art.jpg",
        loginQuote: "Crafted in steel for modern homes.",
      },
    });
    assert.equal(merged.authPages.loginImage, "https://res.cloudinary.com/demo/image/upload/v1/login-art.jpg");
    assert.equal(merged.authPages.loginQuote, "Crafted in steel for modern homes.");
    // Sibling register defaults remain intact
    assert.equal(merged.authPages.registerImage, DEFAULT_SITE_CONTENT.authPages.registerImage);

    const customizer = fs.readFileSync(path.resolve(process.cwd(), "components/AdminCustomizerClient.js"), "utf8");
    assert.ok(customizer.includes('label: "Login & Register"') && customizer.includes('tab === "auth"'));
  });
});

describe("Unit 32: Structured Product Description Editor & Safe AST Renderer", () => {
  it("parses headings, checkmark lists, bullets, ordered lists, spec tables, callouts, and inline bold/italic safely", async () => {
    const {
      PRODUCT_DESCRIPTION_TEMPLATE,
      autoFormatDescription,
      parseInlineTokens,
      parseProductDescription,
      stripDescriptionMarkdown,
    } = await import("../lib/description-format.js");

    const blocks = parseProductDescription(PRODUCT_DESCRIPTION_TEMPLATE);
    assert.ok(blocks.some((b) => b.type === "paragraph"));
    assert.ok(blocks.some((b) => b.type === "heading" && b.text === "Key Features"));
    assert.ok(blocks.some((b) => b.type === "checklist" && b.items.length >= 3));
    assert.ok(blocks.some((b) => b.type === "specs" && b.rows.length >= 3));
    assert.ok(blocks.some((b) => b.type === "bullets" && b.items.length >= 2));
    assert.ok(blocks.some((b) => b.type === "callout"));

    const tokens = parseInlineTokens("**Bold Steel** and *smooth finish* <script>alert(1)</script>");
    assert.equal(tokens[0].type, "bold");
    assert.equal(tokens[0].text, "Bold Steel");
    assert.equal(tokens[2].type, "italic");
    assert.equal(tokens[2].text, "smooth finish");

    // Plain-text SEO stripper removes markdown symbols cleanly
    const plain = stripDescriptionMarkdown("## Key Features\n✓ **Heavy-Duty:** Steel frame");
    assert.equal(plain, "Key Features Heavy-Duty: Steel frame");

    // 1-click Auto-Format converts wall-of-text paragraph into structured headings, features & specs
    const rawWall =
      "Crafted with an asymmetrical metal frame. Why You'll Love It: Unique Design: Precision-welded frame. Built to Last: Heavy-duty steel. Specifications: Frame Material: Mild Steel Dimensions: 10x10x18 inches Package Includes: 1 x Corner Shelf";
    const formatted = autoFormatDescription(rawWall);
    assert.ok(formatted.includes("## Why You'll Love It"));
    assert.ok(formatted.includes("## Specifications"));
    assert.ok(formatted.includes("## Package Includes"));
    assert.ok(formatted.includes("✓ **Unique Design:**"));
    const formattedBlocks = parseProductDescription(formatted);
    assert.ok(formattedBlocks.some((b) => b.type === "checklist"));
    assert.ok(formattedBlocks.some((b) => b.type === "specs"));

    // Verify ProductDescription renderer uses zero dangerouslySetInnerHTML
    const renderer = fs.readFileSync(path.resolve(process.cwd(), "components/ProductDescription.js"), "utf8");
    assert.ok(!renderer.includes("dangerouslySetInnerHTML"), "ProductDescription must stay 100% XSS-safe without dangerouslySetInnerHTML");
  });
});

describe("Unit 33: Admin Editable Website Logo Studio & Main Category Edit Guard", () => {
  it("merges custom brand logo studio options (round circle, rounded box, pill, bg, border, padding, shadow, tagline) cleanly", () => {
    const merged = mergeSiteContent({
      brand: {
        logoUrl: "https://res.cloudinary.com/demo/image/upload/v1/mc-logo.png",
        logoHeight: 48,
        logoShape: "circle",
        logoBg: "dark",
        logoBorder: "brass",
        logoFit: "cover",
        logoPadding: 6,
        logoShadow: true,
        showNameWithLogo: false,
        logoTagline: "LAHORE STUDIO",
      },
    });
    assert.equal(merged.brand.logoUrl, "https://res.cloudinary.com/demo/image/upload/v1/mc-logo.png");
    assert.equal(merged.brand.logoHeight, 48);
    assert.equal(merged.brand.logoShape, "circle");
    assert.equal(merged.brand.logoBg, "dark");
    assert.equal(merged.brand.logoBorder, "brass");
    assert.equal(merged.brand.logoFit, "cover");
    assert.equal(merged.brand.logoPadding, 6);
    assert.equal(merged.brand.logoShadow, true);
    assert.equal(merged.brand.showNameWithLogo, false);
    assert.equal(merged.brand.logoTagline, "LAHORE STUDIO");

    const header = fs.readFileSync(path.resolve(process.cwd(), "components/Header.js"), "utf8");
    const footer = fs.readFileSync(path.resolve(process.cwd(), "components/Footer.js"), "utf8");
    const customizer = fs.readFileSync(path.resolve(process.cwd(), "components/AdminCustomizerClient.js"), "utf8");
    const catClient = fs.readFileSync(path.resolve(process.cwd(), "components/AdminCategoriesClient.js"), "utf8");
    const catApi = fs.readFileSync(path.resolve(process.cwd(), "app/api/categories/[id]/route.js"), "utf8");

    assert.ok(header.includes("BrandLogo") && footer.includes("BrandLogo"), "Header and Footer must render BrandLogo");
    assert.ok(
      customizer.includes("cz-logo-shape-") &&
        customizer.includes('id="cz-logo-padding"') &&
        customizer.includes('id="cz-logo-shadow"') &&
        customizer.includes('id="cz-logo-tagline"'),
      "AdminCustomizerClient must expose full Logo Studio controls (shape/bg/border/padding/shadow/tagline)"
    );
    assert.ok(
      catClient.includes("setCategories") &&
        catClient.includes("fetchJson") &&
        catClient.includes("disabled={editingChildCount > 0}") &&
        catApi.includes('revalidatePath("/", "layout")'),
      "Admin main categories editing must safely lock parent dropdown when children exist, sync state via fetchJson, and revalidate site layout"
    );
  });
});

describe("Unit 34: Product Videos & Animated Floating Hero/Product Slideshow", () => {
  it("detects video URLs cleanly, excludes videos from image-only card/colour lists, and supports Hero multi-slide animation", async () => {
    const {
      buildProductColorOptions,
      isAllowedUploadUrl,
      isVideoMediaUrl,
      optimizeVideoUrl,
      parseProductImages,
      parseProductMedia,
      parseProductVideos,
      videoPosterUrl,
    } = await import("../lib/store.js");

    assert.equal(isVideoMediaUrl("/api/uploads/vid-123.mp4"), true);
    assert.equal(isVideoMediaUrl("https://res.cloudinary.com/demo/video/upload/v1/metal-canvas/products/demo.mp4"), true);
    assert.equal(isVideoMediaUrl("/images/metal_shelf.jpg"), false);
    assert.equal(isAllowedUploadUrl("/api/uploads/vid-123.mp4"), true);
    assert.ok(
      optimizeVideoUrl("https://res.cloudinary.com/demo/video/upload/v1/demo.mp4").includes("/video/upload/q_auto,f_auto/")
    );
    assert.ok(
      videoPosterUrl("https://res.cloudinary.com/demo/video/upload/v1/demo.mp4").endsWith(".jpg")
    );

    const mockProduct = {
      image: "/images/metal_shelf.jpg",
      images: JSON.stringify([
        "/images/console_stand.jpg",
        "https://res.cloudinary.com/demo/video/upload/v1/showcase.mp4",
      ]),
      variants: "[]",
      price: 5000,
      stock: 5,
    };

    assert.equal(parseProductMedia(mockProduct).length, 3);
    assert.equal(parseProductImages(mockProduct).length, 2);
    assert.equal(parseProductVideos(mockProduct).length, 1);

    // Multi-photo products with no admin variants must NOT auto-generate fake options;
    // explicit variants must never map to video URLs
    const noVariantOpts = buildProductColorOptions(mockProduct);
    assert.equal(noVariantOpts.mode, "none");
    assert.equal(noVariantOpts.options.length, 0);

    const variantOpts = buildProductColorOptions({
      ...mockProduct,
      variants: JSON.stringify([
        { label: "Natural Oak", finish: "Oak", price: 5000, stock: 4 },
        { label: "Walnut", finish: "Walnut", price: 5200, stock: 3 },
      ]),
    });
    assert.equal(variantOpts.mode, "variants");
    assert.equal(variantOpts.options.length, 2);
    assert.ok(variantOpts.options.every((o) => !isVideoMediaUrl(o.image)));

    // Hero slideshow defaults merge cleanly
    const merged = mergeSiteContent({
      hero: {
        images: ["/images/console_stand.jpg", "/images/partition_screen.jpg"],
        autoRotate: true,
        intervalSeconds: 4,
      },
    });
    assert.equal(merged.hero.images.length, 2);
    assert.equal(merged.hero.intervalSeconds, 4);

    const heroComp = fs.readFileSync(path.resolve(process.cwd(), "components/HeroShowcase.js"), "utf8");
    const pdpComp = fs.readFileSync(path.resolve(process.cwd(), "components/ProductDetailClient.js"), "utf8");
    const prodForm = fs.readFileSync(path.resolve(process.cwd(), "components/ProductForm.js"), "utf8");
    assert.ok(
      heroComp.includes("hero-float-anim") &&
        heroComp.includes("hero-dots") &&
        heroComp.includes("window.setTimeout") &&
        !heroComp.includes("onMouseEnter") &&
        !heroComp.includes("prefers-reduced-motion"),
      "HeroShowcase must run a reliable chained timeout slideshow that does not stall on hover or OS reduced-motion"
    );
    assert.ok(
      pdpComp.includes("<video") &&
        pdpComp.includes("window.setTimeout") &&
        !pdpComp.includes("prefers-reduced-motion"),
      "ProductDetailClient must render video player & reliable auto-slide photo timer"
    );
    assert.ok(prodForm.includes('id="pf-gallery-videos"'), "ProductForm must provide admin product video upload");
  });
});

describe("Unit 35: Performance, Server Caching, Image Budgets & GPU Paint Guard", () => {
  it("keeps all local studio images compressed below 250 KB each and total under 2.2 MB", () => {
    const imgDir = path.resolve(process.cwd(), "public/images");
    const files = fs.readdirSync(imgDir).filter((f) => /\.jpe?g$/i.test(f));
    assert.ok(files.length >= 13, "Expected all 13 studio images in public/images");
    let totalBytes = 0;
    for (const file of files) {
      const size = fs.statSync(path.join(imgDir, file)).size;
      totalBytes += size;
      assert.ok(
        size < 250 * 1024,
        `Studio image ${file} is ${(size / 1024).toFixed(1)} KB — keep under 250 KB for fast mobile loads`
      );
    }
    assert.ok(
      totalBytes < 2.2 * 1024 * 1024,
      `Total studio image weight is ${(totalBytes / 1024 / 1024).toFixed(2)} MB — keep under 2.2 MB`
    );
  });

  it("deduplicates and caches shared DB reads with tag invalidation and avoids heavy CSS paint traps", () => {
    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), "lib/settings.js"), "utf8");
    const contentSrc = fs.readFileSync(path.resolve(process.cwd(), "lib/site-content.js"), "utf8");
    const catalogSrc = fs.readFileSync(path.resolve(process.cwd(), "lib/catalog.js"), "utf8");
    const authSrc = fs.readFileSync(path.resolve(process.cwd(), "lib/auth.js"), "utf8");
    const layoutSrc = fs.readFileSync(path.resolve(process.cwd(), "app/layout.js"), "utf8");
    const cssSrc = fs.readFileSync(path.resolve(process.cwd(), "app/globals.css"), "utf8");
    const schemaSrc = fs.readFileSync(path.resolve(process.cwd(), "prisma/schema.prisma"), "utf8");
    const cardMediaSrc = fs.readFileSync(path.resolve(process.cwd(), "components/ProductCardMedia.js"), "utf8");

    assert.ok(
      settingsSrc.includes("unstable_cache") && settingsSrc.includes("invalidateCacheTags"),
      "lib/settings.js must cache store settings and invalidate cache on save"
    );
    assert.ok(
      contentSrc.includes("getStoreSettingsMap") && contentSrc.includes("invalidateCacheTags"),
      "lib/site-content.js must reuse the cached StoreSetting map and invalidate on save"
    );
    assert.ok(
      catalogSrc.includes("unstable_cache") && catalogSrc.includes("findHomeCatalog") && catalogSrc.includes("getProductBySlug"),
      "lib/catalog.js must provide cached lean home catalog, category tree, and product lookups"
    );
    assert.ok(authSrc.includes("cache(async"), "lib/auth.js must deduplicate getCurrentUser per request via React.cache");
    assert.ok(
      layoutSrc.includes('display: "swap"') && layoutSrc.includes('preconnect("https://res.cloudinary.com"'),
      "app/layout.js must configure font display: swap and React 19 Cloudinary preconnect"
    );
    assert.ok(!cssSrc.includes("feTurbulence"), "globals.css must not paint full-screen SVG feTurbulence filters");
    assert.ok(!cssSrc.includes("mix-blend-mode: multiply"), "globals.css must not apply full-viewport mix-blend-mode overlays");
    assert.ok(
      schemaSrc.includes("@@index([active, createdAt])") && schemaSrc.includes("@@index([approved, rating, createdAt])"),
      "prisma/schema.prisma must index active product sorting and homepage review queries"
    );
    assert.ok(
      cardMediaSrc.includes("onPointerEnter") && cardMediaSrc.includes("revealSecondary"),
      "ProductCardMedia must defer loading secondary hover photos until pointer hover/focus"
    );
  });
});

describe("Unit 36: Hero Auto-Slide Reliability, Permanent Product Delete & Admin Sales Reset", () => {
  it("keeps Hero slides mounted post-hydration with explicit opacity/zIndex and clean RootLayout without manual <head>", () => {
    const heroSrc = fs.readFileSync(path.resolve(process.cwd(), "components/HeroShowcase.js"), "utf8");
    const layoutSrc = fs.readFileSync(path.resolve(process.cwd(), "app/layout.js"), "utf8");

    assert.ok(!layoutSrc.includes("<head>"), "RootLayout must use react-dom preconnect instead of a manual <head> tag");
    assert.ok(
      heroSrc.includes("useSyncExternalStore") &&
        heroSrc.includes("zIndex: isActive ? 1 : 0") &&
        heroSrc.includes('loading="eager"') &&
        heroSrc.includes("window.setTimeout"),
      "HeroShowcase must eagerly preload slides post-hydration and switch active slides cleanly on timer"
    );
  });

  it("supports permanent deletion of archived products (?force=1) and admin-only sales history reset", () => {
    const prodDeleteApi = fs.readFileSync(path.resolve(process.cwd(), "app/api/products/[id]/route.js"), "utf8");
    const prodActions = fs.readFileSync(path.resolve(process.cwd(), "components/AdminProductActions.js"), "utf8");
    const salesResetApi = fs.readFileSync(path.resolve(process.cwd(), "app/api/admin/sales-reset/route.js"), "utf8");
    const salesResetBtn = fs.readFileSync(path.resolve(process.cwd(), "components/AdminSalesResetButton.js"), "utf8");

    assert.ok(
      prodDeleteApi.includes('get("force") === "1"') && prodDeleteApi.includes("tx.orderItem.deleteMany"),
      "DELETE /api/products/[id] must support ?force=1 permanent deletion inside an atomic transaction"
    );
    assert.ok(
      prodActions.includes("Delete Permanently") && prodActions.includes("?force=1") && prodActions.includes("fetchJson"),
      "AdminProductActions must expose Delete Permanently for archived products using fetchJson"
    );
    assert.ok(
      salesResetApi.includes("requireAdmin()") &&
        salesResetApi.includes('"RESET SALES"') &&
        salesResetApi.includes("tx.order.deleteMany") &&
        salesResetApi.includes("usedCount: 0"),
      "POST /api/admin/sales-reset must enforce admin auth, typed confirmation, and atomic reset of orders & coupon usage"
    );
    assert.ok(
      salesResetBtn.includes('id="admin-reset-sales-btn"') &&
        salesResetBtn.includes("fetchJson") &&
        salesResetBtn.includes("deleteArchivedProducts"),
      "AdminSalesResetButton must provide safe typed confirmation and optional archived-product deletion"
    );
  });
});

describe("Unit 37: Custom Order Mandatory 60% Advance & 40% Ready Balance Engine", () => {
  it("computes exact 60% advance and 40% balance splits with zero rounding drift", () => {
    const s1 = computeCustomPaymentSplit(20000);
    assert.equal(s1.advanceAmount, 12000);
    assert.equal(s1.balanceAmount, 8000);
    assert.equal(s1.advanceAmount + s1.balanceAmount, 20000);

    const s2 = computeCustomPaymentSplit(12500);
    assert.equal(s2.advanceAmount, 7500);
    assert.equal(s2.balanceAmount, 5000);

    const odd = computeCustomPaymentSplit(10001);
    assert.equal(odd.advanceAmount + odd.balanceAmount, 10001);
    assert.equal(odd.advanceAmount, 6001);
    assert.equal(odd.balanceAmount, 4000);

    assert.ok(CUSTOM_PAYMENT_STATUSES.includes("ADVANCE_PAID"));
    assert.ok(CUSTOM_PAYMENT_STATUSES.includes("BALANCE_PENDING_VERIFICATION"));
  });

  it("tracks 2-stage payment state and blocks workshop processing / dispatch unless milestones are met", () => {
    // Stage 1: Unpaid quote -> 60% advance due, cannot start production or complete
    const unpaid = getCustomPaymentState({ quotedPrice: 15000, status: "QUOTED", paymentStatus: "UNPAID" });
    assert.equal(unpaid.canPayAdvance, true);
    assert.equal(unpaid.canPayBalance, false);
    assert.equal(unpaid.advanceAmount, 9000);
    assert.equal(unpaid.balanceAmount, 6000);
    assert.equal(unpaid.paidSoFar, 0);

    assert.ok(validateCustomTransition({ nextStatus: "IN_PRODUCTION", nextPaymentStatus: "UNPAID" }));
    assert.ok(validateCustomTransition({ nextStatus: "IN_PRODUCTION", nextPaymentStatus: "PENDING_VERIFICATION" }));
    assert.ok(validateCustomTransition({ nextStatus: "READY_FOR_BALANCE", nextPaymentStatus: "UNPAID" }));
    assert.ok(validateCustomTransition({ nextStatus: "COMPLETED", nextPaymentStatus: "UNPAID" }));

    // Stage 2: 60% Advance verified -> Production & Ready-for-Balance allowed, but COMPLETED still blocked until 40% paid
    assert.equal(validateCustomTransition({ nextStatus: "IN_PRODUCTION", nextPaymentStatus: "ADVANCE_PAID" }), null);
    assert.equal(validateCustomTransition({ nextStatus: "READY_FOR_BALANCE", nextPaymentStatus: "ADVANCE_PAID" }), null);
    assert.ok(validateCustomTransition({ nextStatus: "COMPLETED", nextPaymentStatus: "ADVANCE_PAID" }));
    assert.ok(validateCustomTransition({ nextStatus: "COMPLETED", nextPaymentStatus: "BALANCE_PENDING_VERIFICATION" }));

    const ready = getCustomPaymentState({ quotedPrice: 15000, status: "READY_FOR_BALANCE", paymentStatus: "ADVANCE_PAID" });
    assert.equal(ready.canPayAdvance, false);
    assert.equal(ready.canPayBalance, true);
    assert.equal(ready.requiresBalanceNow, true);
    assert.equal(ready.paidSoFar, 9000);
    assert.equal(ready.remainingDue, 6000);

    // Stage 3: 100% Paid -> COMPLETED / Dispatch allowed
    assert.equal(validateCustomTransition({ nextStatus: "COMPLETED", nextPaymentStatus: "PAID" }), null);
    const paid = getCustomPaymentState({ quotedPrice: 15000, status: "COMPLETED", paymentStatus: "PAID" });
    assert.equal(paid.isAdvancePaid, true);
    assert.equal(paid.isBalancePaid, true);
    assert.equal(paid.remainingDue, 0);

    // Server APIs enforce 60/40 logic directly
    const actionApi = fs.readFileSync(path.resolve(process.cwd(), "app/api/custom-requests/action/route.js"), "utf8");
    const adminApi = fs.readFileSync(path.resolve(process.cwd(), "app/api/custom-requests/[id]/route.js"), "utf8");
    assert.ok(
      actionApi.includes("computeCustomPaymentSplit") && actionApi.includes('action === "pay_balance"'),
      "Customer custom-request action API must enforce 60% advance and 40% pay_balance server-side"
    );
    assert.ok(
      adminApi.includes("validateCustomTransition") && adminApi.includes("readyImage"),
      "Admin custom-request API must enforce 60/40 transition gates and support finished product photo"
    );
  });
});

describe("Unit 38: Per-Product Cash on Delivery (COD) & Advance Payment Guard", () => {
  it("defaults new products to advance-only (allowCod: false) unless admin explicitly enables COD", () => {
    const base = {
      name: "Walnut Floating Metal Shelf",
      description: "Heavy gauge mild steel shelf with solid walnut planks.",
      image: "/images/metal_shelf.jpg",
      price: 11500,
      stock: 5,
      categoryId: 1,
    };
    const defaultParsed = parseProductInput(base);
    assert.equal(defaultParsed.data.allowCod, false);

    const codEnabled = parseProductInput({ ...base, allowCod: true });
    assert.equal(codEnabled.data.allowCod, true);
  });

  it("allows COD only when every cart item has allowCod enabled and blocks mixed or advance-only carts", () => {
    const allCod = evaluateCartCodEligibility([
      { id: 1, name: "Shelf A", allowCod: true },
      { id: 2, name: "Clock B", allowCod: true },
    ]);
    assert.equal(allCod.codAllowed, true);
    assert.deepEqual(allCod.advanceOnlyItems, []);

    const mixed = evaluateCartCodEligibility([
      { id: 1, name: "Shelf A", allowCod: true },
      { id: 2, name: "Custom Partition", allowCod: false },
    ]);
    assert.equal(mixed.codAllowed, false);
    assert.deepEqual(mixed.advanceOnlyItems, ["Custom Partition"]);

    const missingFlag = evaluateCartCodEligibility([{ id: 3, name: "Sculpture C" }]);
    assert.equal(missingFlag.codAllowed, false);
    assert.deepEqual(missingFlag.advanceOnlyItems, ["Sculpture C"]);

    const orderServiceSrc = fs.readFileSync(path.resolve(process.cwd(), "lib/order-service.js"), "utf8");
    const productFormSrc = fs.readFileSync(path.resolve(process.cwd(), "components/ProductForm.js"), "utf8");
    const checkoutSrc = fs.readFileSync(path.resolve(process.cwd(), "app/checkout/CheckoutForm.js"), "utf8");

    assert.ok(
      orderServiceSrc.includes('method.id === "COD"') && orderServiceSrc.includes("evaluateCartCodEligibility"),
      "lib/order-service.js must strictly block COD orders server-side when any product does not allow COD"
    );
    assert.ok(
      productFormSrc.includes('id="pf-allow-cod"'),
      "ProductForm must expose the per-product Allow Cash on Delivery (COD) checkbox"
    );
    assert.ok(
      checkoutSrc.includes("evaluateCartCodEligibility") && checkoutSrc.includes('id="cod-advance-only-notice"'),
      "CheckoutForm must hide COD and show advance-payment-required notice when cart has advance-only products"
    );
  });
});

describe("Unit 39: Consistent Sale Badge & Original Price Display (Single & Multi-Variant Products)", () => {
  it("always resolves originalPrice alongside discounted price for single and multi-variant products", () => {
    // 1. Simple product with comparePrice
    const simple = resolveProductPricing({ price: 4500, comparePrice: 6000, variants: "[]" });
    assert.equal(simple.price, 4500);
    assert.equal(simple.originalPrice, 6000);
    assert.equal(simple.onSale, true);
    assert.equal(simple.discountPercent, 25);
    assert.equal(simple.hasMultiplePrices, false);

    // 2. Multi-variant product (same-priced colours) with product-level comparePrice
    const colorVariants = JSON.stringify([
      { label: "Matte Black", price: 4500, stock: 5 },
      { label: "Brushed Gold", price: 4500, stock: 4 },
    ]);
    const colorCard = resolveProductPricing({ price: 4500, comparePrice: 6000, variants: colorVariants });
    assert.equal(colorCard.price, 4500);
    assert.equal(colorCard.originalPrice, 6000);
    assert.equal(colorCard.onSale, true);
    assert.equal(colorCard.discountPercent, 25);
    assert.equal(colorCard.hasMultiplePrices, false);

    // 3. Multi-variant product (different sizes/prices) with product-level & per-variant comparePrice
    const sizeVariants = JSON.stringify([
      { label: "Small 2-Tier", price: 4500, stock: 5 },
      { label: "Medium 3-Tier", price: 6500, comparePrice: 8000, stock: 4 },
    ]);
    const sizeCard = resolveProductPricing({ price: 4500, comparePrice: 6000, variants: sizeVariants });
    assert.equal(sizeCard.price, 4500);
    assert.equal(sizeCard.originalPrice, 6000);
    assert.equal(sizeCard.onSale, true);
    assert.equal(sizeCard.hasMultiplePrices, true);

    const parsedSizes = parseProductVariants(sizeVariants);
    const mediumPdp = resolveProductPricing({ price: 4500, comparePrice: 6000, variants: sizeVariants }, parsedSizes[1]);
    assert.equal(mediumPdp.price, 6500);
    assert.equal(mediumPdp.originalPrice, 8000);
    assert.equal(mediumPdp.onSale, true);
    assert.equal(mediumPdp.discountPercent, 19);

    // 4. Non-sale product (no comparePrice or comparePrice <= price)
    const regular = resolveProductPricing({ price: 5000, comparePrice: 5000, variants: "[]" });
    assert.equal(regular.onSale, false);
    assert.equal(regular.originalPrice, null);
    assert.equal(regular.discountPercent, 0);
  });

  it("renders crossed-out original price alongside discounted price on ProductCard, PDP, and Wishlist", () => {
    const cardSrc = fs.readFileSync(path.resolve(process.cwd(), "components/ProductCard.js"), "utf8");
    const pdpSrc = fs.readFileSync(path.resolve(process.cwd(), "components/ProductDetailClient.js"), "utf8");
    const wishSrc = fs.readFileSync(path.resolve(process.cwd(), "app/wishlist/page.js"), "utf8");

    assert.ok(cardSrc.includes("resolveProductPricing"), "ProductCard must use resolveProductPricing");
    assert.ok(
      !cardSrc.includes("variants.length <= 1"),
      "ProductCard must NEVER hide original compare-at price when product has multiple variants"
    );
    assert.ok(
      cardSrc.includes("price-original") && cardSrc.includes("formatPKR(originalPrice)"),
      "ProductCard must render crossed-out original price whenever onSale is true"
    );
    assert.ok(
      pdpSrc.includes("resolveProductPricing(product, activeVariant)") && pdpSrc.includes("tag-sale"),
      "ProductDetailClient must resolve original price + discount tag even when variants are selected"
    );
    assert.ok(
      wishSrc.includes("price-original") && wishSrc.includes("formatPKR(p.comparePrice)"),
      "WishlistPage must also display crossed-out original price alongside discounted price"
    );
  });
});

describe("Unit 40: Brand Search SEO (301 Apex->WWW Redirect, Site Name AlternateName, SameAs & Canonicals)", () => {
  it("emits Google Site Name alternateName, custom logo ImageObject, accurate Pakistan region, and sanitized sameAs links", () => {
    const [org, web] = buildOrganizationAndWebsiteLd({
      settings: {
        storeName: "Metal Canvas",
        email: "infometalcanvas@gmail.com",
        city: "Bakka Purana, Haripur, 22660 Pakistan",
      },
      content: {
        brand: { logoUrl: "https://res.cloudinary.com/demo/image/upload/v1/logo.png" },
        social: {
          googleBusinessUrl: "https://maps.google.com/?cid=12345",
          instagramUrl: "https://www.instagram.com/metalcanvas.me",
          facebookUrl: "javascript:alert(1)",
        },
      },
      baseUrl: "https://www.metalcanvas.me",
    });

    assert.ok(Array.isArray(org.alternateName) && org.alternateName.includes("MetalCanvas"));
    assert.ok(Array.isArray(web.alternateName) && web.alternateName.includes("metalcanvas.me"));
    assert.equal(org.logo["@type"], "ImageObject");
    assert.equal(org.logo.url, "https://res.cloudinary.com/demo/image/upload/v1/logo.png");
    assert.equal(org.address.addressRegion, "Khyber Pakhtunkhwa");
    assert.equal(org.address.postalCode, "22660");
    assert.deepEqual(org.sameAs, [
      "https://maps.google.com/?cid=12345",
      "https://www.instagram.com/metalcanvas.me",
    ]);
  });

  it("redirects apex metalcanvas.me -> www.metalcanvas.me with 301 and sets explicit per-page canonicals without RootLayout inheritance leak", () => {
    const nextCfg = fs.readFileSync(path.resolve(process.cwd(), "next.config.mjs"), "utf8");
    const layoutSrc = fs.readFileSync(path.resolve(process.cwd(), "app/layout.js"), "utf8");
    const homeSrc = fs.readFileSync(path.resolve(process.cwd(), "app/page.js"), "utf8");
    const contactSrc = fs.readFileSync(path.resolve(process.cwd(), "app/contact/page.js"), "utf8");
    const trackSrc = fs.readFileSync(path.resolve(process.cwd(), "app/track/page.js"), "utf8");

    assert.ok(
      nextCfg.includes('value: "metalcanvas.me"') &&
        nextCfg.includes("https://www.metalcanvas.me/:path*") &&
        nextCfg.includes("permanent: true"),
      "next.config.mjs must permanently 301-redirect metalcanvas.me to https://www.metalcanvas.me"
    );
    assert.ok(
      !layoutSrc.includes('canonical: "/"'),
      "RootLayout must not set canonical: '/' globally so child routes never inherit home canonical"
    );
    assert.ok(homeSrc.includes('canonical: "/"') && homeSrc.includes('"en-PK"'), "HomePage must define canonical '/' and en-PK hreflang");
    assert.ok(contactSrc.includes('canonical: "/contact"'), "ContactPage must define its own canonical");
    assert.ok(trackSrc.includes('canonical: "/track"'), "TrackPage must define its own canonical");
  });
});

describe("Unit 41: 3-Layer Product Catalog, Dynamic Visibility, Multi-Facet Filters & Smart Search", () => {
  it("defines the full 8-category master taxonomy and hides empty categories/sub-categories dynamically", async () => {
    const {
      MASTER_CATEGORY_TREE,
      filterActiveCategoryTree,
    } = await import("../lib/catalog-taxonomy.js");

    assert.equal(MASTER_CATEGORY_TREE.length, 8, "Must define all 8 master main categories");
    const expectedSlugs = [
      "wall-decor-shelves",
      "shelving-storage-racks",
      "metal-furniture",
      "showpieces-tabletop-decor",
      "outdoor-garden-bbq",
      "architectural-home-fixtures",
      "commercial-industrial",
      "custom-fabrication",
    ];
    assert.deepEqual(MASTER_CATEGORY_TREE.map((c) => c.slug), expectedSlugs);
    const totalSubs = MASTER_CATEGORY_TREE.reduce((sum, c) => sum + c.subCategories.length, 0);
    assert.equal(totalSubs, 31, "Must define all 31 master sub-categories");

    // Simulate today's 2-product catalog (1 in Corner Shelves, 1 in Display Racks)
    const mockRoots = MASTER_CATEGORY_TREE.map((m, idx) => ({
      id: idx + 1,
      name: m.name,
      slug: m.slug,
      totalProducts: m.slug === "wall-decor-shelves" || m.slug === "shelving-storage-racks" ? 1 : 0,
      children: m.subCategories.map((s, j) => ({
        id: (idx + 1) * 100 + j,
        name: s.name,
        slug: s.slug,
        _count: { products: s.slug === "corner-shelves" || s.slug === "display-racks" ? 1 : 0 },
      })),
    }));

    const active = filterActiveCategoryTree(mockRoots);
    assert.deepEqual(active.map((r) => r.slug), ["wall-decor-shelves", "shelving-storage-racks"]);
    assert.deepEqual(active[0].children.map((c) => c.slug), ["corner-shelves"]);
    assert.deepEqual(active[1].children.map((c) => c.slug), ["display-racks"]);

    // When a product is later added to Outdoor -> BBQ Grills, it appears automatically!
    mockRoots[4].totalProducts = 1;
    mockRoots[4].children[0]._count.products = 1;
    const afterAddingBbq = filterActiveCategoryTree(mockRoots);
    assert.equal(afterAddingBbq.length, 3);
    assert.equal(afterAddingBbq[2].slug, "outdoor-garden-bbq");
    assert.deepEqual(afterAddingBbq[2].children.map((c) => c.slug), ["bbq-grills-stands"]);
  });

  it("filters across composable facets with live counts and matches hidden Roman Urdu searchKeywords", async () => {
    const {
      filterCatalogProducts,
      getProductColorSwatches,
      scoreSmartSearch,
    } = await import("../lib/catalog-taxonomy.js");

    const sampleCatalog = [
      {
        id: 15,
        slug: "geometric-floating-corner-wall-shelf-heavy-duty-black-metal-wood",
        name: "Geometric Floating Corner Wall Shelf – Heavy-Duty Black Metal & Wood",
        description: "Wall-mounted mild steel and solid wood corner shelf.",
        price: 2600,
        comparePrice: 3500,
        stock: 15,
        availability: "ready-made",
        materials: JSON.stringify(["Mild Steel (MS)", "Metal + Wood"]),
        colors: JSON.stringify(["Matte Black", "Brushed Gold", "Ivory White"]),
        placement: JSON.stringify(["Wall-Mounted"]),
        rooms: JSON.stringify(["Living Room", "Bedroom", "Kitchen"]),
        sizeBucket: "Compact",
        searchKeywords: JSON.stringify(["kona shelf", "wall stand", "deewar shelf", "steel shelf"]),
        variants: JSON.stringify([
          { label: "Matt Black", finish: "Matte Black", price: 2600, stock: 5, availability: "ready-made" },
          { label: "Golden", finish: "Brushed Gold", price: 2600, stock: 5, availability: "ready-made" },
          { label: "Custom Shade", finish: "Custom Color", price: 2800, stock: 0, availability: "made-to-order" },
        ]),
        category: { id: 101, name: "Corner Shelves", slug: "corner-shelves", parentSlug: "wall-decor-shelves", parentName: "Wall Decor & Shelves" },
      },
      {
        id: 16,
        slug: "modern-asymmetrical-tubular-metal-shelving-unit-4-tier-freestanding-display-rack",
        name: "Modern Asymmetrical Tubular Metal Shelving Unit – 4-Tier Freestanding Display Rack",
        description: "4-tier freestanding tubular mild steel rack.",
        price: 32000,
        comparePrice: 37000,
        stock: 17,
        availability: "ready-made",
        materials: JSON.stringify(["Mild Steel (MS)"]),
        colors: JSON.stringify(["Coral Red", "Ivory White", "Matte Black", "Olive Green"]),
        placement: JSON.stringify(["Freestanding"]),
        rooms: JSON.stringify(["Living Room", "Home Office & Study", "Commercial"]),
        sizeBucket: "Large",
        searchKeywords: JSON.stringify(["loha rack", "metal rack", "bookshelf", "4 tier rack"]),
        variants: JSON.stringify([
          { label: "Coral Red", finish: "Coral Red", price: 32000, stock: 4, availability: "ready-made" },
          { label: "Olive Green", finish: "Olive Green", price: 32000, stock: 5, availability: "ready-made" },
        ]),
        category: { id: 201, name: "Display Racks", slug: "display-racks", parentSlug: "shelving-storage-racks", parentName: "Shelving & Storage Racks" },
      },
    ];

    // Hidden Roman Urdu search keywords match cleanly without being rendered on UI
    assert.ok(scoreSmartSearch(sampleCatalog[0], "kona shelf") > 0);
    assert.ok(scoreSmartSearch(sampleCatalog[0], "wall stand") > 0);
    assert.equal(scoreSmartSearch(sampleCatalog[1], "kona shelf"), 0);
    assert.ok(scoreSmartSearch(sampleCatalog[1], "loha rack") > 0);
    assert.ok(scoreSmartSearch(sampleCatalog[1], "bookshelf") > 0);

    // Multi-facet composable filter: Material = Metal + Wood & Placement = Wall-Mounted
    const woodWall = filterCatalogProducts(sampleCatalog, {
      material: "Metal + Wood",
      placement: "Wall-Mounted",
    });
    assert.equal(woodWall.products.length, 1);
    assert.equal(woodWall.products[0].id, 15);

    // Dynamic facet options only include values matching >= 1 product (e.g., Stainless Steel SS omitted)
    const allFiltered = filterCatalogProducts(sampleCatalog, {});
    assert.ok(allFiltered.facets.materials.every((m) => m.count > 0));
    assert.ok(!allFiltered.facets.materials.some((m) => m.value === "Stainless Steel (SS)"));
    assert.equal(allFiltered.facets.sizeBuckets.find((s) => s.value === "Compact")?.count, 1);
    assert.equal(allFiltered.facets.sizeBuckets.find((s) => s.value === "Large")?.count, 1);
    assert.ok(!allFiltered.facets.sizeBuckets.some((s) => s.value === "Medium"));

    // Color swatch extraction distinguishes Ready-Made vs Made-to-Order variants
    const swatches = getProductColorSwatches(sampleCatalog[0]);
    assert.equal(swatches.length, 3);
    assert.equal(swatches[0].availability, "ready-made");
    assert.equal(swatches[2].availability, "made-to-order");
  });

  it("migrates live products non-destructively in syncMasterTaxonomyAndLiveProducts and enforces 4-link Header + Cards + PDP", async () => {
    const { syncMasterTaxonomyAndLiveProducts } = await import("../lib/taxonomy-sync.js");

    // Build lightweight in-memory Prisma mock simulating the exact live Neon DB state
    let nextCatId = 3;
    const catStore = [
      { id: 1, name: "Ready Made", slug: "ready-made", parentId: null, sortOrder: 1 },
      { id: 2, name: "Custom", slug: "custom", parentId: null, sortOrder: 2 },
    ];
    const prodStore = [
      {
        id: 15,
        slug: "geometric-floating-corner-wall-shelf-heavy-duty-black-metal-wood",
        name: "Geometric Floating Corner Wall Shelf – Heavy-Duty Black Metal & Wood",
        price: 2600,
        image: "https://res.cloudinary.com/demo/corner.jpg",
        availability: "ready-made",
        materials: "[]",
        colors: "[]",
        placement: "[]",
        rooms: "[]",
        sizeBucket: "Medium",
        searchKeywords: "[]",
        categoryId: 1,
      },
      {
        id: 16,
        slug: "modern-asymmetrical-tubular-metal-shelving-unit-4-tier-freestanding-display-rack",
        name: "Modern Asymmetrical Tubular Metal Shelving Unit – 4-Tier Freestanding Display Rack",
        price: 32000,
        image: "https://res.cloudinary.com/demo/rack.jpg",
        availability: "ready-made",
        materials: "[]",
        colors: "[]",
        placement: "[]",
        rooms: "[]",
        sizeBucket: "Medium",
        searchKeywords: "[]",
        categoryId: 1,
      },
    ];

    const mockPrisma = {
      category: {
        async upsert({ where, update, create }) {
          let row = catStore.find((c) => c.slug === where.slug);
          if (row) {
            Object.assign(row, update);
          } else {
            row = { id: nextCatId++, ...create };
            catStore.push(row);
          }
          return row;
        },
        async findUnique({ where }) {
          const row = catStore.find((c) => c.slug === where.slug);
          if (!row) return null;
          return {
            ...row,
            _count: {
              products: prodStore.filter((p) => p.categoryId === row.id).length,
              children: catStore.filter((c) => c.parentId === row.id).length,
            },
          };
        },
        async delete({ where }) {
          const idx = catStore.findIndex((c) => c.id === where.id);
          if (idx >= 0) catStore.splice(idx, 1);
        },
      },
      product: {
        async findMany() {
          return prodStore.map((p) => ({
            ...p,
            category: catStore.find((c) => c.id === p.categoryId) || null,
          }));
        },
        async update({ where, data }) {
          const p = prodStore.find((x) => x.id === where.id);
          Object.assign(p, data);
          return p;
        },
      },
    };

    const res = await syncMasterTaxonomyAndLiveProducts(mockPrisma);
    assert.equal(res.categoriesUpserted, 39, "8 main categories + 31 sub-categories = 39");
    assert.equal(res.productsEnriched, 2);
    assert.equal(res.legacyRemoved, 2, "Empty legacy ready-made & custom roots cleaned up safely");

    // Real prices & Cloudinary images remain 100% untouched!
    assert.equal(prodStore[0].price, 2600);
    assert.equal(prodStore[0].image, "https://res.cloudinary.com/demo/corner.jpg");
    assert.equal(catStore.find((c) => c.id === prodStore[0].categoryId)?.slug, "corner-shelves");
    assert.ok(prodStore[0].searchKeywords.includes("kona shelf"));

    assert.equal(prodStore[1].price, 32000);
    assert.equal(prodStore[1].image, "https://res.cloudinary.com/demo/rack.jpg");
    assert.equal(catStore.find((c) => c.id === prodStore[1].categoryId)?.slug, "display-racks");
    assert.ok(prodStore[1].searchKeywords.includes("loha rack"));

    // Verify Header has the clean top tabs (Home, Shop, Custom Design) + Browse by Category + ProductCard / PDP enhancements
    const headerSrc = fs.readFileSync(path.resolve(process.cwd(), "components/Header.js"), "utf8");
    const cardSrc = fs.readFileSync(path.resolve(process.cwd(), "components/ProductCard.js"), "utf8");
    const pdpSrc = fs.readFileSync(path.resolve(process.cwd(), "components/ProductDetailClient.js"), "utf8");
    const shopPageSrc = fs.readFileSync(path.resolve(process.cwd(), "app/shop/page.js"), "utf8");
    assert.ok(
      headerSrc.includes('"Home"') &&
        headerSrc.includes('"Shop"') &&
        headerSrc.includes('"Custom Design"') &&
        !headerSrc.includes("BrowseCategoryMenu"),
      "Header must render clean Home, Shop, Custom Design tabs without BrowseCategoryMenu"
    );
    assert.ok(cardSrc.includes("Ready to Ship") && cardSrc.includes("card-swatches"), "ProductCard must render Ready to Ship badge & color swatches");
    assert.ok(pdpSrc.includes("Ready-Made (In Stock)") && pdpSrc.includes("Made-to-Order"), "PDP variant selector must distinguish Ready-Made vs Made-to-Order");
    assert.ok(
      shopPageSrc.includes('from "@/lib/catalog-taxonomy"') && !shopPageSrc.includes("ShopFilterSidebar"),
      "Server Component app/shop/page.js must stay simple without ShopFilterSidebar and import buildShopUrl from shared lib/catalog-taxonomy"
    );
  });
});

describe("Unit 42: Compact Badges, Pure Click-to-Zoom + Photo Numbering & Mandatory Checkout Without Postal Code", () => {
  it("keeps card badges compact, uses pure click-to-zoom without zoom buttons/hints, numbers photos, and removes postal code while enforcing all checkout fields", () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), "app/globals.css"), "utf8");
    const pdpSrc = fs.readFileSync(path.resolve(process.cwd(), "components/ProductDetailClient.js"), "utf8");
    const checkoutSrc = fs.readFileSync(path.resolve(process.cwd(), "app/checkout/CheckoutForm.js"), "utf8");

    assert.ok(
      css.includes(".product-media .tag") &&
        css.includes(".product-media .wish-fab") &&
        css.includes("font-size: 0.56rem"),
      "Product card overlays must be compact micro-badges tucked into the corners"
    );
    assert.ok(
      css.includes(".pdp-media.is-zoomable") &&
        css.includes("cursor: zoom-in") &&
        css.includes("cursor: grab") &&
        css.includes("cursor: grabbing") &&
        css.includes("touch-action: none") &&
        css.includes(".pdp-thumb-num"),
      "PDP CSS must support pure click-to-zoom drag-pan and numbered thumbnails"
    );
    assert.ok(
      !pdpSrc.includes("pdp-zoom-controls") &&
        !pdpSrc.includes("pdp-zoom-hint") &&
        !pdpSrc.includes("Click photo to zoom") &&
        pdpSrc.includes("handleZoomPointerDown") &&
        pdpSrc.includes("handleZoomPointerMove") &&
        pdpSrc.includes("handleZoomPointerUp") &&
        pdpSrc.includes("pdp-thumb-num"),
      "ProductDetailClient must use pure click-to-zoom/drag-pan without separate zoom buttons or on-screen zoom hint text, and show photo numbers"
    );
    assert.ok(
      !checkoutSrc.includes("co-postal") &&
        !checkoutSrc.includes("Postal code") &&
        checkoutSrc.includes('id="co-notes"') &&
        /id="co-notes"[\s\S]{0,120}required/.test(checkoutSrc) &&
        /id="co-province"[\s\S]{0,120}required/.test(checkoutSrc),
      "CheckoutForm must remove Postal code and make all delivery details (including province and order notes/landmark) mandatory"
    );
  });
});

describe("Unit 43: Pakistan Province -> City Cross-Check Validation & Location Order", () => {
  it("verifies Pakistani cities against their selected province, resolves aliases, and catches wrong-province mismatches", async () => {
    const {
      getCitiesForProvince,
      validateCityInProvince,
    } = await import("../lib/pakistan-locations.js");

    // Valid matches (including aliases & local towns)
    assert.equal(validateCityInProvince("Lahore", "Punjab").ok, true);
    assert.equal(validateCityInProvince("lhr", "Punjab").city, "Lahore");
    assert.equal(validateCityInProvince("Haripur", "Khyber Pakhtunkhwa").ok, true);
    assert.equal(validateCityInProvince("Bakka Purana", "Khyber Pakhtunkhwa").ok, true);
    assert.equal(validateCityInProvince("Karachi", "Sindh").ok, true);
    assert.equal(validateCityInProvince("Islamabad", "Islamabad Capital Territory").ok, true);
    assert.equal(validateCityInProvince("Mirpur", "Azad Jammu & Kashmir").ok, true);
    assert.equal(validateCityInProvince("Skardu", "Gilgit-Baltistan").ok, true);
    assert.equal(validateCityInProvince("Gwadar", "Balochistan").ok, true);

    // Wrong-province mismatches are strictly caught and identify the right province
    const khiInPunjab = validateCityInProvince("Karachi", "Punjab");
    assert.equal(khiInPunjab.ok, false);
    assert.equal(khiInPunjab.mismatch, true);
    assert.equal(khiInPunjab.expectedProvince, "Sindh");

    const haripurInPunjab = validateCityInProvince("Haripur", "Punjab");
    assert.equal(haripurInPunjab.ok, false);
    assert.equal(haripurInPunjab.expectedProvince, "Khyber Pakhtunkhwa");

    // Unknown/foreign city rejected cleanly with typo suggestion when close
    const typo = validateCityInProvince("Lahor", "Punjab");
    assert.equal(typo.ok, false);
    assert.equal(typo.suggestedCity, "Lahore");

    const foreign = validateCityInProvince("London", "Punjab");
    assert.equal(foreign.ok, false);

    // Every province has curated cities
    assert.ok(getCitiesForProvince("Punjab").length >= 40);
    assert.ok(getCitiesForProvince("Khyber Pakhtunkhwa").includes("Haripur"));
  });

  it("orders Province before City before Street Address on Checkout and enforces cross-check server-side", () => {
    const checkoutSrc = fs.readFileSync(path.resolve(process.cwd(), "app/checkout/CheckoutForm.js"), "utf8");
    const orderServiceSrc = fs.readFileSync(path.resolve(process.cwd(), "lib/order-service.js"), "utf8");

    const provIdx = checkoutSrc.indexOf('id="co-province"');
    const cityIdx = checkoutSrc.indexOf('id="co-city"');
    const addrIdx = checkoutSrc.indexOf('id="co-address"');
    assert.ok(provIdx > 0 && cityIdx > provIdx && addrIdx > cityIdx, "Checkout must place Province -> City -> Street Address in exact order");
    assert.ok(checkoutSrc.includes("validateCityInProvince"), "CheckoutForm must cross-check city against selected province");
    assert.ok(orderServiceSrc.includes("validateCityInProvince"), "lib/order-service.js must enforce city-province cross-check server-side");
  });
});

describe("Unit 44: Clean Minimal Mobile Header (Cart + Menu Only), Wishlist Access & Clean Photo Overlays", () => {
  it("keeps mobile header bar free of extra icon buttons while exposing Wishlist in Menu/Desktop/Cards/PDP and removes photo counter & play/pause overlays", () => {
    const headerSrc = fs.readFileSync(path.resolve(process.cwd(), "components/Header.js"), "utf8");
    const actionsSrc = fs.readFileSync(path.resolve(process.cwd(), "components/HeaderActions.js"), "utf8");
    const cardSrc = fs.readFileSync(path.resolve(process.cwd(), "components/ProductCard.js"), "utf8");
    const pdpSrc = fs.readFileSync(path.resolve(process.cwd(), "components/ProductDetailClient.js"), "utf8");
    const css = fs.readFileSync(path.resolve(process.cwd(), "app/globals.css"), "utf8");

    // Top header displays top-left Browse by Category (3-lines), Login/Register, Wishlist (with live count badge) & Cart cleanly
    const browseSrc = fs.readFileSync(path.resolve(process.cwd(), "components/BrowseCategoryMenu.js"), "utf8");
    assert.ok(actionsSrc.includes('id="nav-wishlist"') && actionsSrc.includes("HeartIcon"), "Top header must display Wishlist button with HeartIcon");
    assert.ok(!actionsSrc.includes("UserIcon"), "Header must not render extra User icon button");
    assert.ok(actionsSrc.includes('id="nav-cart"') && actionsSrc.includes("BagIcon"), "Header must retain essential Cart button");
    assert.ok(actionsSrc.includes('id="nav-login"') && actionsSrc.includes('id="nav-register"'), "Header must expose Login and Register buttons");
    assert.ok(browseSrc.includes('id="nav-browse-category"') && browseSrc.includes("MenuIcon"), "Top-left Browse by Category button must use 3-lines MenuIcon");
    assert.ok(browseSrc.includes("onClick={closeDrawer}"), "Browse by Category drawer must auto-close on link click");
    assert.ok(!headerSrc.includes("Shop by Category"), "Header must use top-left Browse by Category drawer instead of inline Shop by Category dropdown");

    // Wishlist save option enabled on Product Cards & PDP; photo counter pill and play/pause overlays remain removed
    const heroSrc = fs.readFileSync(path.resolve(process.cwd(), "components/HeroShowcase.js"), "utf8");
    assert.ok(cardSrc.includes("WishlistButton"), "ProductCard must allow saving items to Wishlist");
    assert.ok(pdpSrc.includes("WishlistButton"), "ProductDetailClient must allow saving items to Wishlist");
    assert.ok(
      !pdpSrc.includes("pdp-counter") && !pdpSrc.includes("pdp-autoplay-btn") && !pdpSrc.includes('id="pdp-autoplay-toggle"'),
      "ProductDetailClient must not overlay photo counter (2/5) or play/pause button icon on product photos"
    );
    assert.ok(
      !heroSrc.includes("hero-pause-btn") && !heroSrc.includes('id="hero-autoplay-toggle"'),
      "HeroShowcase must not render floating play/pause button icon on hero slides"
    );

    // Mobile CSS prevents brand logo/name truncation
    assert.ok(
      css.includes(".header .brand-logo-box"),
      "CSS must cap mobile header logo size cleanly so brand name is never clipped"
    );
  });
});

describe("Unit 45: Ultra-Simple 3-View Navigation (All Products, Ready-Made, Custom Order) & Clean Admin Categories", () => {
  it("removes category dropdowns, filter sidebars, and auto-39-category re-seeding while keeping search, sort/price, and 1-click empty category cleanup", () => {
    const headerSrc = fs.readFileSync(path.resolve(process.cwd(), "components/Header.js"), "utf8");
    const footerSrc = fs.readFileSync(path.resolve(process.cwd(), "components/Footer.js"), "utf8");
    const shopSrc = fs.readFileSync(path.resolve(process.cwd(), "app/shop/page.js"), "utf8");
    const toolbarSrc = fs.readFileSync(path.resolve(process.cwd(), "components/ShopToolbar.js"), "utf8");
    const adminCatSrc = fs.readFileSync(path.resolve(process.cwd(), "components/AdminCategoriesClient.js"), "utf8");
    const releaseSrc = fs.readFileSync(path.resolve(process.cwd(), "scripts/heroku-release.mjs"), "utf8");

    assert.ok(
      headerSrc.includes('"Home"') &&
        headerSrc.includes('"Shop"') &&
        headerSrc.includes('"Custom Design"') &&
        !headerSrc.includes("BrowseCategoryMenu") &&
        !headerSrc.includes("Shop by Category"),
      "Header must expose clean Home, Shop, Custom Design tabs without inline category menus"
    );
    assert.ok(!footerSrc.includes("getCategoryTree"), "Footer must use simple 3-link Shop navigation without nested categories");
    assert.ok(
      !shopSrc.includes("ShopFilterSidebar") &&
        shopSrc.includes("All Products") &&
        shopSrc.includes("settings.showBrowseCategories") &&
        !shopSrc.includes("filter-ready-made") &&
        !shopSrc.includes("filter-custom-order"),
      "Shop page must show clean All Products catalog with Browse by Category hidden unless enabled in Admin"
    );
    assert.ok(
      toolbarSrc.includes('id="shop-search"') &&
        toolbarSrc.includes('id="shop-filter-btn"') &&
        !toolbarSrc.includes("facets.materials") &&
        !toolbarSrc.includes("facets.rooms"),
      "ShopToolbar must keep search + simple Sort & Price without multi-facet category/material/room clutter"
    );
    assert.ok(
      adminCatSrc.includes('id="cat-clean-empty"') && adminCatSrc.includes("cleanEmptyCategories"),
      "AdminCategoriesClient must provide 1-click cleanup for empty unused categories"
    );
    assert.ok(
      !releaseSrc.includes("syncMasterTaxonomyAndLiveProducts"),
      "Heroku release script must not re-create 39 nested categories on every deploy"
    );
    const homeSrc = fs.readFileSync(path.resolve(process.cwd(), "app/page.js"), "utf8");
    assert.ok(
      !homeSrc.includes("dualShowcase") &&
        !homeSrc.includes("dual-grid") &&
        !homeSrc.includes("workshopSection") &&
        !homeSrc.includes("reviewsSection") &&
        !homeSrc.includes("ctaBand") &&
        homeSrc.includes("HomeCatalogSection"),
      "Home page must show only Hero, Trust strip, and Bestsellers straight into the minimal Footer"
    );
    assert.ok(
      footerSrc.includes("Workshop &amp; Contact") &&
        footerSrc.includes("settings.city") &&
        footerSrc.includes("settings.phone") &&
        footerSrc.includes("settings.email") &&
        !footerSrc.includes("Custom Design Studio"),
      "Footer must stay minimal with essential Workshop location, Phone, Email, and Policies only"
    );
  });
});

describe("Unit 46: Strict Card & Bank Cross-Check Validation + Live Gateway Anti-Fake-Payment Guard", () => {
  it("rejects wrong Card & Bank inputs with clear field-level errors and accepts valid inputs", async () => {
    const { validateBankReference, validateBankTransferInput, extractBankAccountNumber, PAKISTAN_BANKS } = await import(
      "../lib/payment-validation.js"
    );
    const now = new Date("2026-12-06T00:00:00Z");

    // Bank account extractor copies ONLY the IBAN or account number, never surrounding instructions
    assert.equal(
      extractBankAccountNumber(
        "Meezan Bank · Title: Metal Canvas · IBAN PK36 MEZN 0001 2345 6789 0123. Enter your sender bank, account title, and transfer reference below."
      ),
      "PK36MEZN0001234567890123"
    );
    assert.equal(
      extractBankAccountNumber("HBL · Title: Hamza Idrees · Account No: 0123-45678901-03. Send receipt."),
      "01234567890103"
    );
    assert.equal(
      extractBankAccountNumber("Meezan Bank A/C # 02190105432198 Title: Metal Canvas"),
      "02190105432198"
    );
    assert.equal(extractBankAccountNumber("Raast ID: 03001234567 · Metal Canvas"), "03001234567");
    assert.equal(extractBankAccountNumber("No account details yet"), "");

    // Card validation catches every class of wrong data
    assert.ok(validateCardInput({ holderName: "12345", number: "4242424242424242", expMonth: "08", expYear: "2028", cvv: "123" }, now).fieldErrors.holderName);
    assert.ok(validateCardInput({ holderName: "Ali Khan", number: "9999999999999999", expMonth: "08", expYear: "2028", cvv: "123" }, now).fieldErrors.number);
    assert.ok(validateCardInput({ holderName: "Ali Khan", number: "4444444444444444", expMonth: "08", expYear: "2028", cvv: "123" }, now).fieldErrors.number);
    assert.ok(validateCardInput({ holderName: "Ali Khan", number: "4242424242424243", expMonth: "08", expYear: "2028", cvv: "123" }, now).fieldErrors.number);
    assert.ok(validateCardInput({ holderName: "Ali Khan", number: "4242424242424242", expMonth: "13", expYear: "2028", cvv: "123" }, now).fieldErrors.expMonth);
    assert.ok(validateCardInput({ holderName: "Ali Khan", number: "4242424242424242", expMonth: "11", expYear: "2026", cvv: "123" }, now).fieldErrors.expMonth);
    assert.ok(validateCardInput({ holderName: "Ali Khan", number: "4242424242424242", expMonth: "08", expYear: "2099", cvv: "123" }, now).fieldErrors.expYear);
    assert.ok(validateCardInput({ holderName: "Ali Khan", number: "4242424242424242", expMonth: "08", expYear: "2028", cvv: "1234" }, now).fieldErrors.cvv, "Visa requires exact 3-digit CVV");
    assert.ok(
      validateCardInput(
        { holderName: "Ali Khan", number: "4242424242424242", expMonth: "08", expYear: "2028", cvv: "123" },
        now,
        { rejectTestCards: true }
      ).fieldErrors.number,
      "Production mode must reject known test card numbers"
    );

    // Bank Transfer validation rejects short/fake/dummy/non-digit TIDs & missing sender info
    assert.ok(PAKISTAN_BANKS.includes("Meezan Bank") && PAKISTAN_BANKS.includes("HBL (Habib Bank)"));
    assert.equal(validateBankReference("1234").ok, false);
    assert.equal(validateBankReference("abcdef").ok, false);
    assert.equal(validateBankReference("000000").ok, false);
    assert.equal(validateBankReference("12345678").ok, false);
    assert.equal(validateBankReference("test-987654").ok, false);
    assert.equal(validateBankReference("IBFT-84920194").ok, true);

    const badBank = validateBankTransferInput({ senderBank: "", senderName: "1234", paymentRef: "123456" });
    assert.equal(badBank.ok, false);
    assert.ok(badBank.fieldErrors.senderBank && badBank.fieldErrors.senderName && badBank.fieldErrors.paymentRef);

    const goodBank = validateBankTransferInput({
      senderBank: "Meezan Bank",
      senderName: "Muhammad Ali",
      paymentRef: "IBFT-84920194",
    });
    assert.equal(goodBank.ok, true);
    assert.equal(goodBank.formattedRef, "Meezan Bank · Muhammad Ali · TID: IBFT-84920194");
  });

  it("blocks fake PAID card orders when no live gateway is configured and wires real Safepay + Stripe verification routes", () => {
    const chargeSrc = fs.readFileSync(path.resolve(process.cwd(), "lib/card-charge.js"), "utf8");
    const checkoutSrc = fs.readFileSync(path.resolve(process.cwd(), "app/checkout/CheckoutForm.js"), "utf8");
    const safepayCb = fs.readFileSync(path.resolve(process.cwd(), "app/api/payments/safepay/callback/route.js"), "utf8");
    const safepayWh = fs.readFileSync(path.resolve(process.cwd(), "app/api/payments/safepay/webhook/route.js"), "utf8");
    const stripeVerify = fs.readFileSync(path.resolve(process.cwd(), "app/api/payments/stripe/verify/route.js"), "utf8");

    assert.ok(
      chargeSrc.includes("GATEWAY_NOT_CONFIGURED") &&
        chargeSrc.includes("createSafepayCheckoutSession") &&
        chargeSrc.includes("createStripeCheckoutSession") &&
        chargeSrc.includes("verifySafepayTrackerSignature") &&
        chargeSrc.includes("verifySafepayWebhookSignature"),
      "lib/card-charge.js must support real Safepay Pakistan + Stripe gateways and refuse fake charges when unconfigured"
    );
    assert.ok(
      checkoutSrc.includes("validateCardInput") &&
        checkoutSrc.includes("validateBankTransferInput") &&
        checkoutSrc.includes("extractBankAccountNumber") &&
        checkoutSrc.includes('id="co-copy-bank-account"') &&
        checkoutSrc.includes('id="co-sender-bank"') &&
        checkoutSrc.includes('id="co-sender-name"') &&
        checkoutSrc.includes("gatewayRedirectUrl"),
      "CheckoutForm must validate Card & Bank Transfer live, copy ONLY the bank account/IBAN, and redirect to live gateway checkout when active"
    );
    assert.ok(safepayCb.includes("verifySafepayTrackerSignature") && safepayCb.includes("settleVerifiedGatewayPayment"));
    assert.ok(safepayWh.includes("verifySafepayWebhookSignature") && safepayWh.includes("x-sfpy-signature"));
    assert.ok(stripeVerify.includes("verifyStripeCheckoutSession") && stripeVerify.includes("settleVerifiedGatewayPayment"));
  });
});

describe("Unit 47: No Auto-Generated Product Options + Readable Sans-Serif Default & Admin Font Customizer", () => {
  it("never fabricates 'Option 1 (Main)' options on PDP, Cart Sync, or Order Service when a product has no variants", () => {
    const pdpSrc = fs.readFileSync(path.resolve(process.cwd(), "components/ProductDetailClient.js"), "utf8");
    const cartSyncSrc = fs.readFileSync(path.resolve(process.cwd(), "app/api/cart/sync/route.js"), "utf8");
    const orderServiceSrc = fs.readFileSync(path.resolve(process.cwd(), "lib/order-service.js"), "utf8");

    assert.ok(
      !pdpSrc.includes("Select Colour / Variant Photo") && !pdpSrc.includes("Option 1 (Main)"),
      "ProductDetailClient must not render auto-generated photo option selectors when no variants exist"
    );
    assert.ok(
      !cartSyncSrc.includes("Option 1 (Main)") && !cartSyncSrc.includes("Option ${"),
      "Cart sync API must not invent Option 1 / Option N labels for products without variants"
    );
    assert.ok(
      !orderServiceSrc.includes("Option 1 (Main)") && !orderServiceSrc.includes("Option ${"),
      "Order service must not invent Option 1 / Option N labels for products without variants"
    );
  });

  it("defaults to clean readable Inter sans-serif and exposes Admin Fonts Customizer with live preview", () => {
    assert.equal(DEFAULT_SITE_CONTENT.theme.fontPreset, "inter");
    for (const key of ["inter", "plus-jakarta", "dm-sans", "poppins", "montserrat", "editorial"]) {
      assert.ok(FONT_PRESETS[key]?.display && FONT_PRESETS[key]?.body, `FONT_PRESETS must define ${key}`);
    }
    const merged = mergeSiteContent({ theme: { fontPreset: "dm-sans" } });
    assert.equal(merged.theme.fontPreset, "dm-sans");

    const layoutSrc = fs.readFileSync(path.resolve(process.cwd(), "app/layout.js"), "utf8");
    const siteContentSrc = fs.readFileSync(path.resolve(process.cwd(), "lib/site-content.js"), "utf8");
    const globalsSrc = fs.readFileSync(path.resolve(process.cwd(), "app/globals.css"), "utf8");
    const customizerSrc = fs.readFileSync(path.resolve(process.cwd(), "components/AdminCustomizerClient.js"), "utf8");

    assert.ok(
      layoutSrc.includes("Inter") &&
        layoutSrc.includes("Plus_Jakarta_Sans") &&
        layoutSrc.includes("DM_Sans") &&
        layoutSrc.includes("Poppins") &&
        layoutSrc.includes("Montserrat") &&
        layoutSrc.includes("Open_Sans") &&
        layoutSrc.includes("FONT_VARS_CLASS"),
      "app/layout.js must self-host all curated sans-serif & optional editorial Google Fonts and attach FONT_VARS_CLASS"
    );
    assert.ok(
      siteContentSrc.includes("--font-display") &&
        siteContentSrc.includes("--font-body") &&
        siteContentSrc.includes("--heading-weight") &&
        siteContentSrc.includes("--heading-tracking"),
      "lib/site-content.js themeStyleFor must output full typography CSS variables"
    );
    assert.ok(
      globalsSrc.includes("var(--font-inter)") &&
        globalsSrc.includes("var(--heading-weight, 600)") &&
        globalsSrc.includes(".font-preset-grid") &&
        globalsSrc.includes(".font-live-preview"),
      "app/globals.css must default to Inter sans-serif and style the Admin Font Customizer"
    );
    assert.ok(
      customizerSrc.includes('id: "fonts"') &&
        customizerSrc.includes('id="cz-fonts-panel"') &&
        customizerSrc.includes('id="cz-font-live-preview"') &&
        customizerSrc.includes("document.documentElement") &&
        customizerSrc.includes("FONT_PRESETS"),
      "AdminCustomizerClient must expose a Fonts section with instant live verification preview"
    );
  });
});

describe("Unit 48: Simplified Custom Order Form (Title, Description, Reference Photo/Link — No Category Wall)", () => {
  it("validates optional reference URLs safely and round-trips custom briefs cleanly", () => {
    assert.equal(sanitizeCustomReferenceLink("").ok, true);
    assert.equal(sanitizeCustomReferenceLink("").url, "");
    assert.equal(sanitizeCustomReferenceLink("https://www.pinterest.com/pin/12345/").ok, true);
    assert.equal(sanitizeCustomReferenceLink("www.pinterest.com/pin/12345").url, "https://www.pinterest.com/pin/12345");
    assert.equal(sanitizeCustomReferenceLink("drive.google.com/file/d/abc").url, "https://drive.google.com/file/d/abc");

    assert.equal(sanitizeCustomReferenceLink("javascript:alert(1)").ok, false);
    assert.equal(sanitizeCustomReferenceLink("not-a-valid-url").ok, false);
    assert.equal(sanitizeCustomReferenceLink("https://example.com/" + "a".repeat(500)).ok, false);

    const combined = composeCustomBrief("3-tier matte black corner shelf, 36x12 inches, qty 2", "https://pinterest.com/pin/999");
    const split = splitCustomBrief(combined);
    assert.equal(split.text, "3-tier matte black corner shelf, 36x12 inches, qty 2");
    assert.equal(split.referenceLink, "https://pinterest.com/pin/999");

    const plainOnly = splitCustomBrief("Solid walnut and steel serving tray, 18x12 inches");
    assert.equal(plainOnly.text, "Solid walnut and steel serving tray, 18x12 inches");
    assert.equal(plainOnly.referenceLink, "");
  });

  it("removes category pills and extra spec clutter from CustomDesignForm while exposing Title, Description, Upload, and Reference Link", () => {
    const formSrc = fs.readFileSync(path.resolve(process.cwd(), "app/custom-design/CustomDesignForm.js"), "utf8");
    const apiSrc = fs.readFileSync(path.resolve(process.cwd(), "app/api/custom-requests/route.js"), "utf8");
    const adminSrc = fs.readFileSync(path.resolve(process.cwd(), "components/AdminCustomOrdersClient.js"), "utf8");
    const trackerSrc = fs.readFileSync(path.resolve(process.cwd(), "components/CustomRequestOnlinePanel.js"), "utf8");
    const emailSrc = fs.readFileSync(path.resolve(process.cwd(), "lib/email.js"), "utf8");

    assert.ok(
      formSrc.includes('id="cd-title"') &&
        formSrc.includes('id="cd-desc"') &&
        formSrc.includes('id="cd-upload"') &&
        formSrc.includes('id="cd-ref-link"') &&
        !formSrc.includes("CUSTOM_ITEM_TYPES") &&
        !formSrc.includes("CUSTOM_FINISHES") &&
        !formSrc.includes('id="cd-dim"') &&
        !formSrc.includes('id="cd-finish"') &&
        !formSrc.includes('id="cd-qty"') &&
        !formSrc.includes('id="cd-budget"'),
      "CustomDesignForm must stay clean and simple with Title, Description, Reference Image, Reference Link, and Contact fields only"
    );
    assert.ok(
      apiSrc.includes("sanitizeCustomReferenceLink") && apiSrc.includes("composeCustomBrief"),
      "POST /api/custom-requests must validate referenceLink and compose brief safely"
    );
    const pdfSrc = fs.readFileSync(path.resolve(process.cwd(), "lib/receipt-pdf.js"), "utf8");
    assert.ok(
      adminSrc.includes("splitCustomBrief") &&
        trackerSrc.includes("splitCustomBrief") &&
        (emailSrc.includes("splitCustomBrief") || pdfSrc.includes("splitCustomBrief")),
      "Admin panel, Customer tracker, and PDF email attachments must render split description and clickable reference link"
    );
  });
});

describe("Unit 49: Multi-Engine Exact-Brand SEO (Bing, Edge, DuckDuckGo, Yahoo, Google + IndexNow)", () => {
  it("builds valid same-host IndexNow payloads, verifies static key file, and submits cleanly", async () => {
    const cfg = getIndexNowConfig({ NEXT_PUBLIC_SITE_URL: "https://www.metalcanvas.me" });
    assert.equal(cfg.host, "www.metalcanvas.me");
    assert.equal(cfg.key, DEFAULT_INDEXNOW_KEY);
    assert.equal(cfg.keyLocation, `https://www.metalcanvas.me/${DEFAULT_INDEXNOW_KEY}.txt`);

    // Static verification key file in public/ must match DEFAULT_INDEXNOW_KEY exactly
    const keyFile = fs.readFileSync(path.resolve(process.cwd(), `public/${DEFAULT_INDEXNOW_KEY}.txt`), "utf8").trim();
    assert.equal(keyFile, DEFAULT_INDEXNOW_KEY);

    // Cross-host URLs are dropped and valid paths are normalized & deduplicated
    const payload = buildIndexNowPayload(
      ["/", "/shop", "/shop", "https://www.metalcanvas.me/custom-design", "https://evil.example.com/phish"],
      { NEXT_PUBLIC_SITE_URL: "https://www.metalcanvas.me" }
    );
    assert.deepEqual(payload.urlList, [
      "https://www.metalcanvas.me/",
      "https://www.metalcanvas.me/shop",
      "https://www.metalcanvas.me/custom-design",
    ]);

    // Localhost is safely skipped without hitting external IndexNow endpoint
    const localSkip = await submitUrlsToIndexNow(["/"], { NEXT_PUBLIC_SITE_URL: "http://localhost:3000" });
    assert.equal(localSkip.skipped, true);

    // Production submit posts exact JSON to api.indexnow.org
    let captured = null;
    const res = await submitUrlsToIndexNow(
      ["/", "/shop"],
      { NEXT_PUBLIC_SITE_URL: "https://www.metalcanvas.me" },
      async (url, opts) => {
        captured = { url, body: JSON.parse(opts.body) };
        return { status: 202, text: async () => "" };
      }
    );
    assert.equal(res.ok, true);
    assert.equal(res.submittedCount, 2);
    assert.equal(captured.url, "https://api.indexnow.org/indexnow");
    assert.equal(captured.body.host, "www.metalcanvas.me");
  });

  it("emits exact-brand disambiguation Schema, Bing verification routes, multi-engine robots, image sitemap & brand-first H1", () => {
    const [org, web] = buildOrganizationAndWebsiteLd({
      settings: { storeName: "Metal Canvas", email: "info@metalcanvas.me", city: "Bakka Purana, Haripur, 22660 Pakistan" },
      baseUrl: "https://www.metalcanvas.me",
    });
    assert.ok(org.disambiguatingDescription.includes("www.metalcanvas.me") && org.legalName === "Metal Canvas");
    assert.ok(web.alternateName.includes("www.metalcanvas.me") && web.alternateName.includes("Metal Canvas Official"));

    const homeLd = buildHomeWebPageLd({ settings: { storeName: "Metal Canvas" }, baseUrl: "https://www.metalcanvas.me" });
    assert.equal(homeLd["@type"], "WebPage");
    assert.equal(homeLd.about["@id"], "https://www.metalcanvas.me/#organization");

    const layoutSrc = fs.readFileSync(path.resolve(process.cwd(), "app/layout.js"), "utf8");
    const homeSrc = fs.readFileSync(path.resolve(process.cwd(), "app/page.js"), "utf8");
    const heroSrc = fs.readFileSync(path.resolve(process.cwd(), "components/HeroShowcase.js"), "utf8");
    const robotsSrc = fs.readFileSync(path.resolve(process.cwd(), "app/robots.js"), "utf8");
    const sitemapSrc = fs.readFileSync(path.resolve(process.cwd(), "app/sitemap.js"), "utf8");
    const bingXmlSrc = fs.readFileSync(path.resolve(process.cwd(), "app/BingSiteAuth.xml/route.js"), "utf8");
    const indexApiSrc = fs.readFileSync(path.resolve(process.cwd(), "app/api/admin/indexnow/route.js"), "utf8");
    const settingsFormSrc = fs.readFileSync(path.resolve(process.cwd(), "components/AdminSettingsForm.js"), "utf8");

    assert.ok(layoutSrc.includes('"msvalidate.01"') && layoutSrc.includes("bingbot"), "RootLayout must emit Bing verification & bingbot directives");
    assert.ok(homeSrc.includes("buildHomeWebPageLd") && homeSrc.includes("Official Store"), "HomePage must render WebPage JSON-LD and Official Store title");
    assert.ok(heroSrc.includes("hero-h1-brand") && heroSrc.includes("h1HasBrand"), "HeroShowcase must ensure exact brand name appears inside Homepage H1");
    assert.ok(
      robotsSrc.includes('"Bingbot"') && robotsSrc.includes('"msnbot"') && robotsSrc.includes('"DuckDuckBot"') && robotsSrc.includes('"Slurp"'),
      "robots.js must explicitly welcome Bing, DuckDuckGo, Yahoo & Google crawlers"
    );
    assert.ok(sitemapSrc.includes("images:") && sitemapSrc.includes("availability=ready-made"), "sitemap.js must include product images and ready-made catalog");
    assert.ok(bingXmlSrc.includes("<users>") && indexApiSrc.includes("submitUrlsToIndexNow"), "BingSiteAuth.xml & Admin IndexNow endpoint must be wired");
    assert.ok(
      settingsFormSrc.includes('id="st-bing-verify"') && settingsFormSrc.includes('id="submit-indexnow-btn"'),
      "AdminSettingsForm must expose Bing verification input and 1-click IndexNow submit button"
    );
  });
});

describe("Unit 50: Clean Top Header + Admin-Togglable Browse by Category Before Products", () => {
  it("keeps Browse by Category out of Header across all pages and renders it left-side before products ONLY when enabled in Admin Categories", () => {
    const headerSrc = fs.readFileSync(path.resolve(process.cwd(), "components/Header.js"), "utf8");
    const navSrc = fs.readFileSync(path.resolve(process.cwd(), "components/HeaderNav.js"), "utf8");
    const actionsSrc = fs.readFileSync(path.resolve(process.cwd(), "components/HeaderActions.js"), "utf8");
    const browseSrc = fs.readFileSync(path.resolve(process.cwd(), "components/BrowseCategoryMenu.js"), "utf8");
    const shopSrc = fs.readFileSync(path.resolve(process.cwd(), "app/shop/page.js"), "utf8");
    const homeCatalogSrc = fs.readFileSync(path.resolve(process.cwd(), "components/HomeCatalogSection.js"), "utf8");
    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), "lib/settings.js"), "utf8");
    const cssSrc = fs.readFileSync(path.resolve(process.cwd(), "app/globals.css"), "utf8");

    // Header has BrandLogo on far top-left with ZERO Browse by Category button on any page
    assert.ok(headerSrc.includes('id="nav-logo"') && !headerSrc.includes("BrowseCategoryMenu"), "Header must not render BrowseCategoryMenu on home or internal pages");

    // Primary tabs: Home, Shop, Custom Design
    assert.ok(
      headerSrc.includes('{ href: "/", label: "Home" }') &&
        headerSrc.includes('{ href: "/shop", label: "Shop" }') &&
        headerSrc.includes('{ href: "/custom-design", label: "Custom Design" }'),
      "Header must expose Home, Shop, and Custom Design top tabs"
    );

    // Top right actions: Login, Register, Wishlist, Cart (and NO duplicate right-side hamburger menu)
    assert.ok(
      actionsSrc.includes('href="/login"') &&
        actionsSrc.includes('href="/register"') &&
        actionsSrc.includes('id="nav-wishlist"') &&
        actionsSrc.includes('id="nav-cart"') &&
        !actionsSrc.includes('id="nav-menu-toggle"'),
      "HeaderActions must show Login, Register, Wishlist, and Cart without a duplicate right-side hamburger icon"
    );

    // Browse by Category is OFF by default in settings, toggleable in Admin Categories, and renders left-side before products when enabled
    const adminCatSrc = fs.readFileSync(path.resolve(process.cwd(), "components/AdminCategoriesClient.js"), "utf8");
    const resetApiSrc = fs.readFileSync(path.resolve(process.cwd(), "app/api/categories/reset/route.js"), "utf8");
    assert.ok(
      settingsSrc.includes('"showBrowseCategories"') && settingsSrc.includes('map.showBrowseCategories === "true"'),
      "lib/settings.js must default showBrowseCategories to false (OFF) until admin enables it"
    );
    assert.ok(
      adminCatSrc.includes('id="cat-toggle-browse-btn"') && adminCatSrc.includes("showBrowseCategories"),
      "Admin Categories must expose a 1-click Enable/Hide Browse by Category toggle"
    );
    assert.ok(
      shopSrc.includes("settings.showBrowseCategories") &&
        shopSrc.includes("products-browse-bar") &&
        homeCatalogSrc.includes("showBrowseCategories") &&
        homeCatalogSrc.includes("products-browse-bar"),
      "Browse by Category must render on the left side right before products start when enabled"
    );
    assert.ok(
      browseSrc.includes("MenuIcon") &&
        browseSrc.includes("Browse by Category") &&
        browseSrc.includes("createPortal") &&
        browseSrc.includes('id="browse-category-drawer"') &&
        browseSrc.includes('id="cat-drawer-all-products"') &&
        !browseSrc.includes("Ready-Made (In Stock)") &&
        !browseSrc.includes("Custom Design Studio") &&
        !browseSrc.includes("Track Order") &&
        !browseSrc.includes("My Account"),
      "BrowseCategoryMenu must show ONLY All Products plus active admin-added categories without extra menu clutter"
    );
    assert.ok(
      adminCatSrc.includes('id="cat-reset-all"') && resetApiSrc.includes('"all-products"'),
      "Admin Categories must provide a 1-click Reset to All Products Only action"
    );

    // Mobile top tabs strip renders Home, Shop, Custom Design, Login & Register at the top on mobile too
    assert.ok(
      navSrc.includes("mobile-top-tabs") && navSrc.includes('href="/login"') && navSrc.includes('href="/register"'),
      "HeaderNav must render a sleek mobile top tabs strip for Home, Shop, Custom Design, Login, and Register"
    );
    assert.ok(
      cssSrc.includes(".products-browse-bar") && cssSrc.includes(".cat-drawer-panel") && cssSrc.includes(".mobile-top-tabs"),
      "globals.css must style the left products-browse-bar, left drawer, and mobile top tabs"
    );
  });
});

describe("Unit 51: Explicit Add to Cart & Add to Wishlist Actions on Every Product + Cart-to-Checkout Flow", () => {
  it("renders both Add to Cart and Add to Wishlist buttons on ProductCard and PDP, flowing into Cart -> Checkout", () => {
    const cardSrc = fs.readFileSync(path.resolve(process.cwd(), "components/ProductCard.js"), "utf8");
    const cardCheckoutSrc = fs.readFileSync(path.resolve(process.cwd(), "components/ProductCardCheckoutButton.js"), "utf8");
    const addBtnSrc = fs.readFileSync(path.resolve(process.cwd(), "components/AddToCartButton.js"), "utf8");
    const wishBtnSrc = fs.readFileSync(path.resolve(process.cwd(), "components/WishlistButton.js"), "utf8");
    const pdpSrc = fs.readFileSync(path.resolve(process.cwd(), "components/ProductDetailClient.js"), "utf8");
    const cartProvSrc = fs.readFileSync(path.resolve(process.cwd(), "components/CartProvider.js"), "utf8");
    const cartPageSrc = fs.readFileSync(path.resolve(process.cwd(), "app/cart/page.js"), "utf8");

    assert.ok(
      cardSrc.includes("product-card-actions") &&
        cardSrc.includes("<AddToCartButton") &&
        cardSrc.includes('variant="card"') &&
        cardSrc.includes("ProductCardCheckoutButton") &&
        !cardSrc.includes('"Options"'),
      "Every ProductCard must display Add to Cart, Add to Wishlist, and conditional Checkout once added to cart"
    );
    assert.ok(
      cardCheckoutSrc.includes("if (!inCart) return null") && cardCheckoutSrc.includes('href="/checkout"'),
      "ProductCardCheckoutButton must only appear once the product has been added to cart"
    );
    assert.ok(addBtnSrc.includes('"Add to Cart"'), "AddToCartButton must clearly display 'Add to Cart'");
    assert.ok(
      wishBtnSrc.includes('variant === "card"') && wishBtnSrc.includes("Add to Wishlist"),
      "WishlistButton must expose a clear 'Add to Wishlist' label on both cards and product pages"
    );
    assert.ok(
      pdpSrc.includes('"Add to Cart"') &&
        pdpSrc.includes("WishlistButton") &&
        pdpSrc.includes('items.length > 0') &&
        pdpSrc.includes('id="pdp-checkout"') &&
        pdpSrc.includes('id="pdp-view-cart"'),
      "ProductDetailClient must display Add to Cart and Add to Wishlist, and activate Checkout + View Cart only after an item is added to cart"
    );
    assert.ok(
      cartProvSrc.includes('href="/checkout"') &&
        cartProvSrc.includes("Proceed to Checkout") &&
        cartPageSrc.includes('href="/checkout"') &&
        cartPageSrc.includes("Proceed to checkout"),
      "Cart drawer and Cart page must provide clear Proceed to Checkout navigation"
    );
  });
});

describe("Unit 52: Admin ON/OFF Toggle for Credit / Debit Card Payment Option", () => {
  it("hides Credit / Debit Card cleanly across payment methods, checkout, custom quotes, footer, and APIs when disabled", () => {
    const offMethods = buildPaymentMethods({ bankNote: "Meezan IBAN", cardPaymentEnabled: false });
    assert.deepEqual(offMethods.map((m) => m.id), ["COD", "BANK"]);

    const onMethods = buildPaymentMethods({ bankNote: "Meezan IBAN", cardPaymentEnabled: true });
    assert.deepEqual(onMethods.map((m) => m.id), ["CARD", "COD", "BANK"]);

    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), "lib/settings.js"), "utf8");
    const adminSettingsSrc = fs.readFileSync(path.resolve(process.cwd(), "components/AdminSettingsForm.js"), "utf8");
    const checkoutSrc = fs.readFileSync(path.resolve(process.cwd(), "app/checkout/CheckoutForm.js"), "utf8");
    const customPanelSrc = fs.readFileSync(path.resolve(process.cwd(), "components/CustomRequestOnlinePanel.js"), "utf8");
    const customActionSrc = fs.readFileSync(path.resolve(process.cwd(), "app/api/custom-requests/action/route.js"), "utf8");
    const expressApiSrc = fs.readFileSync(path.resolve(process.cwd(), "app/api/orders/express/route.js"), "utf8");
    const footerSrc = fs.readFileSync(path.resolve(process.cwd(), "components/Footer.js"), "utf8");

    assert.ok(
      settingsSrc.includes('"cardPaymentEnabled"') && settingsSrc.includes('map.cardPaymentEnabled === "true"'),
      "lib/settings.js must default cardPaymentEnabled to false (OFF) until admin enables it"
    );
    assert.ok(
      adminSettingsSrc.includes('id="st-toggle-card-btn"') && adminSettingsSrc.includes("toggleCardPayments"),
      "AdminSettingsForm must expose a 1-click Enable/Disable Card Option toggle"
    );
    assert.ok(checkoutSrc.includes("settings?.cardPaymentEnabled"), "CheckoutForm must respect cardPaymentEnabled");
    assert.ok(customPanelSrc.includes("settings?.cardPaymentEnabled"), "CustomRequestOnlinePanel must hide Card tab when disabled");
    assert.ok(customActionSrc.includes("!cardEnabled"), "Custom payment API must reject Card when disabled");
    assert.ok(expressApiSrc.includes("!settings.cardPaymentEnabled"), "Express API must reject Card when disabled");
    assert.ok(footerSrc.includes("settings.cardPaymentEnabled"), "Footer must hide Credit / Debit Card pill when disabled");
  });
});

describe("Unit 53: Account Registration Integrity Filters (Name, Email, Strong Password) + Dedicated OTP Page -> Manual Login", () => {
  it("enforces strict human name, RFC email, strong password (not name/email), and confirm-password integrity rules", async () => {
    const {
      validateFullName,
      validateEmail,
      validatePassword,
      validateRegistrationInput,
    } = await import("../lib/auth-validation.js");

    // Full name filters
    assert.equal(validateFullName("").ok, false);
    assert.equal(validateFullName("   ").ok, false);
    assert.equal(validateFullName("Al").ok, false);
    assert.equal(validateFullName("Hamza123").ok, false);
    assert.equal(validateFullName("Hamza@Khan").ok, false);
    assert.equal(validateFullName("Hamza_Idrees").ok, false);
    assert.equal(validateFullName("A".repeat(55)).ok, false);
    assert.equal(validateFullName("One Two Three Four Five Six").ok, false);
    assert.equal(validateFullName("Aaaaa Khan").ok, false);
    const validName = validateFullName("  Hamza   Idrees  ");
    assert.equal(validName.ok, true);
    assert.equal(validName.value, "Hamza Idrees");

    // Email filters
    assert.equal(validateEmail("").ok, false);
    assert.equal(validateEmail("hamza.gmail.com").ok, false);
    assert.equal(validateEmail("hamza@gmail").ok, false);
    assert.equal(validateEmail("hamza@@gmail.com").ok, false);
    assert.equal(validateEmail("hamza..idrees@gmail.com").ok, false);
    assert.equal(validateEmail("hamza@test.123").ok, false);
    assert.equal(validateEmail("hamza idrees@gmail.com").ok, false);
    assert.equal(validateEmail("Hamza.Idrees@Gmail.com").value, "hamza.idrees@gmail.com");

    // Strong password filters
    const ctx = { name: "Hamza Idrees", email: "hamza.pk@gmail.com", phone: "03001234567" };
    assert.equal(validatePassword("Ab1!xyz", ctx).ok, false, "Must reject < 8 chars");
    assert.equal(validatePassword("lowercase1!", ctx).ok, false, "Must require uppercase");
    assert.equal(validatePassword("UPPERCASE1!", ctx).ok, false, "Must require lowercase");
    assert.equal(validatePassword("NoNumber!Aa", ctx).ok, false, "Must require number");
    assert.equal(validatePassword("NoSpecial123A", ctx).ok, false, "Must require special char");
    assert.equal(validatePassword("Has Space1!A", ctx).ok, false, "Must reject spaces");
    assert.equal(validatePassword("Hamza@1234", ctx).ok, false, "Must reject password containing user's name");
    assert.equal(validatePassword("Idrees#999", ctx).ok, false, "Must reject password containing last name");
    assert.equal(validatePassword("Hamza.pk@1!", ctx).ok, false, "Must reject password containing email username");
    assert.equal(validatePassword("A!03001234567", ctx).ok, false, "Must reject password containing mobile number");
    assert.equal(validatePassword("Password@123", ctx).ok, false, "Must reject common weak password");
    assert.equal(validatePassword("ForgeSteel#2026", ctx).ok, true, "Must accept strong unique password");

    // Full registration input + confirm password mismatch
    const mismatch = validateRegistrationInput(
      {
        name: "Hamza Idrees",
        email: "hamza.pk@gmail.com",
        phone: "03001234567",
        password: "ForgeSteel#2026",
        confirmPassword: "ForgeSteel#2025",
      },
      { requireConfirm: true }
    );
    assert.equal(mismatch.ok, false);
    assert.ok(mismatch.fieldErrors.confirmPassword);
  });

  it("wires strict validation on client & server, routes to dedicated /register/verify OTP page, shows Verification Successful, and requires manual Login", () => {
    const authFormSrc = fs.readFileSync(path.resolve(process.cwd(), "components/AuthForm.js"), "utf8");
    const verifyPageSrc = fs.readFileSync(path.resolve(process.cwd(), "app/register/verify/page.js"), "utf8");
    const regApiSrc = fs.readFileSync(path.resolve(process.cwd(), "app/api/auth/register/route.js"), "utf8");
    const verifyApiSrc = fs.readFileSync(path.resolve(process.cwd(), "app/api/auth/register/verify/route.js"), "utf8");
    const resetApiSrc = fs.readFileSync(path.resolve(process.cwd(), "app/api/auth/reset-password/route.js"), "utf8");
    const profileApiSrc = fs.readFileSync(path.resolve(process.cwd(), "app/api/account/profile/route.js"), "utf8");
    const loginPageSrc = fs.readFileSync(path.resolve(process.cwd(), "app/login/page.js"), "utf8");

    assert.ok(
      regApiSrc.includes("validateRegistrationInput") &&
        resetApiSrc.includes("validatePassword") &&
        profileApiSrc.includes("validateFullName") &&
        profileApiSrc.includes("validatePassword"),
      "All auth & profile APIs must enforce shared strict name/email/password validation"
    );
    assert.ok(
      verifyPageSrc.includes('mode="verify"') && authFormSrc.includes("/register/verify?"),
      "Registration must transition to dedicated /register/verify OTP verification page"
    );
    assert.ok(
      authFormSrc.includes('id="otp-verified-success"') &&
        authFormSrc.includes("Verification Successful") &&
        authFormSrc.includes('id="auth-password-rules"') &&
        authFormSrc.includes('id="auth-confirm-password"') &&
        verifyApiSrc.includes('redirectTo: "/login?verified=1"') &&
        !loginPageSrc.includes("initialEmail"),
      "OTP verification must show Verification Successful and redirect to a clean manual Login page without pre-filling credentials or auto-logging in"
    );
  });
});

describe("Unit 54: Mandatory Login Before Checkout & New Account Return Flow", () => {
  it("redirects unauthenticated visitors from /checkout to /login?next=/checkout&reason=checkout and blocks guest POST /api/orders with 401", () => {
    const checkoutPageSrc = fs.readFileSync(path.resolve(process.cwd(), "app/checkout/page.js"), "utf8");
    const checkoutFormSrc = fs.readFileSync(path.resolve(process.cwd(), "app/checkout/CheckoutForm.js"), "utf8");
    const ordersApiSrc = fs.readFileSync(path.resolve(process.cwd(), "app/api/orders/route.js"), "utf8");

    assert.ok(
      checkoutPageSrc.includes('redirect("/login?next=/checkout&reason=checkout")') &&
        checkoutPageSrc.includes("if (!user)"),
      "/checkout must server-redirect unauthenticated users to /login?next=/checkout&reason=checkout"
    );
    assert.ok(
      !checkoutFormSrc.includes("check out below as a guest") &&
        checkoutFormSrc.includes("status === 401") &&
        checkoutFormSrc.includes('/login?next=/checkout&reason=checkout'),
      "CheckoutForm must remove guest checkout prompt and redirect to login on expired 401 sessions"
    );
    assert.ok(
      ordersApiSrc.includes("if (!user)") && ordersApiSrc.includes("401"),
      "POST /api/orders must require an authenticated user and return HTTP 401 to guests"
    );
  });

  it("shows Login-required notice with Create a new account CTA on /login and preserves next=/checkout across Register, Verify OTP, and Login", () => {
    const loginPageSrc = fs.readFileSync(path.resolve(process.cwd(), "app/login/page.js"), "utf8");
    const registerPageSrc = fs.readFileSync(path.resolve(process.cwd(), "app/register/page.js"), "utf8");
    const authFormSrc = fs.readFileSync(path.resolve(process.cwd(), "components/AuthForm.js"), "utf8");

    assert.ok(
      loginPageSrc.includes("checkoutRequired") && registerPageSrc.includes("checkoutRequired"),
      "Login and Register pages must pass checkoutRequired context when redirected from checkout"
    );
    assert.ok(
      authFormSrc.includes('id="checkout-login-notice"') &&
        authFormSrc.includes('id="checkout-create-account-cta"') &&
        authFormSrc.includes('id="register-checkout-notice"') &&
        authFormSrc.includes("const registerHref = `/register${nextQuery}`") &&
        authFormSrc.includes("const loginHref = `/login${nextQuery}`") &&
        authFormSrc.includes("href={registerHref}") &&
        authFormSrc.includes("href={loginHref}"),
      "AuthForm must display checkout login prompt with Create a new account CTA and preserve ?next=/checkout through the entire Login/Register/OTP flow"
    );
  });
});

describe("Unit 55: Street Address Integrity (Blocks Name, Email & Phone Number in Address)", () => {
  it("rejects customer name, email, phone/mobile number, digits-only, and city-only values while accepting real Pakistani addresses", async () => {
    const { validateStreetAddress } = await import("../lib/auth-validation.js");
    const ctx = {
      name: "Hamza Idrees",
      email: "hamza.idrees@gmail.com",
      phone: "03001234567",
      accountName: "Muhammad Hamza",
      accountEmail: "owner.hamza@outlook.com",
      accountPhone: "+923117654321",
      city: "Lahore",
      province: "Punjab",
    };

    // Rejects name / account name / name-only text
    assert.equal(validateStreetAddress("Hamza Idrees", ctx).ok, false);
    assert.equal(validateStreetAddress("hamza idrees", ctx).ok, false);
    assert.equal(validateStreetAddress("Muhammad Hamza", ctx).ok, false);
    assert.equal(validateStreetAddress("Hamza", ctx).ok, false);
    assert.equal(validateStreetAddress("Idrees Hamza", ctx).ok, false);
    assert.equal(validateStreetAddress("Near Hamza Idrees", ctx).ok, false);

    // Rejects email / any email / email username
    assert.equal(validateStreetAddress("hamza.idrees@gmail.com", ctx).ok, false);
    assert.equal(validateStreetAddress("someone@yahoo.com", ctx).ok, false);
    assert.equal(validateStreetAddress("House 12, hamza.idrees@gmail.com", ctx).ok, false);
    assert.equal(validateStreetAddress("hamza.idrees", ctx).ok, false);
    assert.equal(validateStreetAddress("owner.hamza", ctx).ok, false);

    // Rejects own phone number, any Pakistani mobile, or landline/generic phone number
    assert.equal(validateStreetAddress("03001234567", ctx).ok, false);
    assert.equal(validateStreetAddress("+92 300 123 4567", ctx).ok, false);
    assert.equal(validateStreetAddress("0300-1234567", ctx).ok, false);
    assert.equal(validateStreetAddress("House 12, Call 0321-9876543", ctx).ok, false);
    assert.equal(validateStreetAddress("House 12, 7654321", ctx).ok, false);
    assert.equal(validateStreetAddress("042-35761999", ctx).ok, false);
    assert.equal(validateStreetAddress("1234567890", ctx).ok, false);

    // Rejects city/province alone
    assert.equal(validateStreetAddress("Lahore", ctx).ok, false);
    assert.equal(validateStreetAddress("Lahore, Punjab", ctx).ok, false);

    // Accepts genuine Pakistani street addresses (including neighborhood names sharing a word)
    assert.equal(validateStreetAddress("House 12, Street 4, Block B, Gulberg III", ctx).ok, true);
    assert.equal(validateStreetAddress("Flat 3B, Al-Rehman Tower, Main Boulevard, Johar Town", ctx).ok, true);
    assert.equal(validateStreetAddress("Plot 45-C, Phase 6, DHA", ctx).ok, true);
    assert.equal(validateStreetAddress("House 14, Street 3, Hamza Town, Raiwind Road", ctx).ok, true);
    assert.equal(validateStreetAddress("Chak 224 RB, Near Main Bazaar", ctx).ok, true);
  });

  it("enforces validateStreetAddress across CheckoutForm, order-service, AccountProfileForm, profile API, and ProductDetailClient", () => {
    const checkoutSrc = fs.readFileSync(path.resolve(process.cwd(), "app/checkout/CheckoutForm.js"), "utf8");
    const orderServiceSrc = fs.readFileSync(path.resolve(process.cwd(), "lib/order-service.js"), "utf8");
    const profileApiSrc = fs.readFileSync(path.resolve(process.cwd(), "app/api/account/profile/route.js"), "utf8");
    const profileFormSrc = fs.readFileSync(path.resolve(process.cwd(), "components/AccountProfileForm.js"), "utf8");
    const pdpSrc = fs.readFileSync(path.resolve(process.cwd(), "components/ProductDetailClient.js"), "utf8");

    assert.ok(
      checkoutSrc.includes("validateStreetAddress") && checkoutSrc.includes('id="co-address-error"'),
      "CheckoutForm must validate street address live and on submit"
    );
    assert.ok(
      orderServiceSrc.includes("validateStreetAddress"),
      "order-service.js must enforce validateStreetAddress server-side before creating an order"
    );
    assert.ok(
      profileApiSrc.includes("validateStreetAddress") &&
        profileFormSrc.includes("validateStreetAddress") &&
        pdpSrc.includes("validateStreetAddress"),
      "Account profile and PDP express checkout must enforce the same street address integrity rules"
    );
  });
});

describe("Unit 56: Site-Wide Input Integrity (No Strings in Phone, Letters+Spaces Only in Name, No Email/Phone/Name in Address)", () => {
  it("sanitizes name and phone inputs live and strictly rejects strings in phone or digits/symbols in names", async () => {
    const { sanitizeNameInput, sanitizePhoneInput, validatePakPhone, validateFullName } = await import(
      "../lib/auth-validation.js"
    );

    // Name sanitizer strips numbers and special characters, preserving letters and spaces only
    assert.equal(sanitizeNameInput("Hamza123!@# Idrees99"), "Hamza Idrees");
    assert.equal(sanitizeNameInput("  Ali   Khan  "), "Ali Khan ");
    assert.equal(sanitizeNameInput("123456@#$"), "");

    // Phone sanitizer strips all strings/letters while preserving digits and formatting
    assert.equal(sanitizePhoneInput("abc0300xyz1234567"), "03001234567");
    assert.equal(sanitizePhoneInput("hello world"), "");
    assert.equal(sanitizePhoneInput("+92 300-1234567"), "+92 300-1234567");

    // Strict phone validator rejects strings/letters and invalid numbers
    assert.equal(validatePakPhone("hello world", { required: true }).ok, false);
    assert.equal(validatePakPhone("0300abc4567", { required: true }).ok, false);
    assert.equal(validatePakPhone("zero three zero", { required: false }).ok, false);
    assert.equal(validatePakPhone("", { required: false }).ok, true);
    assert.equal(validatePakPhone("03001234567", { required: true }).ok, true);
    assert.equal(validatePakPhone("+92 300 1234567", { required: true }).ok, true);

    // Name validator allows letters + spaces only
    assert.equal(validateFullName("Muhammad Ali").ok, true);
    assert.equal(validateFullName("Ali 123").ok, false);
    assert.equal(validateFullName("Ali@Khan").ok, false);
  });

  it("enforces site-wide name, phone, and address integrity across ALL customer forms and server APIs", () => {
    const read = (rel) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");

    const clientFormsWithNameAndPhone = [
      "components/AuthForm.js",
      "app/checkout/CheckoutForm.js",
      "components/AccountProfileForm.js",
      "app/contact/ContactForm.js",
      "app/custom-design/CustomDesignForm.js",
      "components/ProductDetailClient.js",
    ];
    for (const file of clientFormsWithNameAndPhone) {
      const src = read(file);
      assert.ok(
        src.includes("sanitizeNameInput") &&
          src.includes("sanitizePhoneInput") &&
          src.includes("validateFullName") &&
          src.includes("validatePakPhone"),
        `${file} must enforce live name & phone sanitizers and validators`
      );
    }

    assert.ok(
      read("components/ProductReviews.js").includes("sanitizeNameInput") &&
        read("components/ProductReviews.js").includes("validateFullName") &&
        read("components/SavedCardsManager.js").includes("sanitizeNameInput") &&
        read("components/CustomRequestOnlinePanel.js").includes("sanitizeNameInput") &&
        read("components/AdminSettingsForm.js").includes("sanitizePhoneInput"),
      "Review, Saved Cards, Custom Payment, and Admin Settings forms must enforce name/phone input sanitizers"
    );

    const serverRoutes = [
      ["lib/order-service.js", ["validateFullName", "validateEmail", "validatePakPhone", "validateStreetAddress"]],
      ["app/api/account/profile/route.js", ["validateFullName", "validatePakPhone", "validateStreetAddress"]],
      ["app/api/contact/route.js", ["validateFullName", "validateEmail", "validatePakPhone"]],
      ["app/api/custom-requests/route.js", ["validateFullName", "validateEmail", "validatePakPhone"]],
      ["app/api/products/[id]/reviews/route.js", ["validateFullName"]],
      ["app/api/settings/route.js", ["validateEmail", "/[A-Za-z]/"]],
    ];
    for (const [file, tokens] of serverRoutes) {
      const src = read(file);
      for (const tok of tokens) {
        assert.ok(src.includes(tok), `${file} must enforce ${tok} server-side`);
      }
    }
  });
});

describe("Unit 57: Clean Modern Admin Panel (Zero Dead Legacy Controls)", () => {
  it("removes outdated unused storefront sections from Page Customizer, Categories, ProductForm, Orders, and Invoice", () => {
    const read = (rel) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
    const customizer = read("components/AdminCustomizerClient.js");
    const catClient = read("components/AdminCategoriesClient.js");
    const prodForm = read("components/ProductForm.js");
    const ordersPage = read("app/admin/orders/page.js");
    const invoicePage = read("app/admin/orders/[id]/invoice/page.js");
    const homePage = read("app/page.js");

    // Page Customizer: dead legacy home sections removed, active sections kept
    assert.ok(
      !customizer.includes("dualShowcase") &&
        !customizer.includes("workshopSection") &&
        !customizer.includes("categoriesSection") &&
        !customizer.includes("reviewsSection") &&
        !customizer.includes("ctaBand") &&
        customizer.includes('id: "sections", label: "Home Sections"') &&
        customizer.includes("content.trust.show") &&
        customizer.includes("content.bestsellersSection.show"),
      "AdminCustomizerClient must remove dead legacy Home sections while keeping active Trust Strip & Featured Products"
    );
    assert.ok(
      homePage.includes("content.bestsellersSection.show") && !homePage.includes("categoriesSection.show"),
      "Home page product visibility must map cleanly to bestsellersSection.show"
    );

    // Categories: dead ?tab=dual link and unused cover image upload removed
    assert.ok(
      !catClient.includes("tab=dual") && !catClient.includes('id="cat-img"') && !catClient.includes('id="cat-file"'),
      "AdminCategoriesClient must remove dead Home Showcase Cards link and unused category cover image fields"
    );

    // ProductForm: dead multi-facet sidebar fields removed, active search keywords & color swatches kept
    assert.ok(
      !prodForm.includes('id="pf-size-bucket"') &&
        !prodForm.includes("PLACEMENT_OPTIONS") &&
        !prodForm.includes("ROOM_OPTIONS") &&
        !prodForm.includes("MATERIAL_OPTIONS") &&
        prodForm.includes('id="pf-search-keywords"') &&
        prodForm.includes("COLOR_OPTIONS"),
      "ProductForm must remove unused sidebar facet fields while keeping active searchKeywords and color swatches"
    );

    // Orders & Invoice: removed postalCode
    assert.ok(
      !ordersPage.includes("postalCode") && !invoicePage.includes("postalCode"),
      "Admin Orders and Invoice pages must not render removed postalCode fields"
    );
  });
});

describe("Unit 58: Custom Order Maximum Integrity (All Sections Mandatory + Strict Workshop Filters)", () => {
  it("validates custom titles, workshop descriptions, and hardened reference links against junk/inaccurate data", async () => {
    const { validateCustomTitle, validateCustomDescription } = await import("../lib/auth-validation.js");
    const ctx = { name: "Hamza Idrees", email: "hamza@gmail.com", phone: "03001234567" };

    // Title rejections (short, digits-only, phone, email, repeated junk, dummy words, customer's own name)
    assert.equal(validateCustomTitle("", ctx).ok, false);
    assert.equal(validateCustomTitle("ab", ctx).ok, false);
    assert.equal(validateCustomTitle("123456", ctx).ok, false);
    assert.equal(validateCustomTitle("03001234567", ctx).ok, false);
    assert.equal(validateCustomTitle("hamza@gmail.com", ctx).ok, false);
    assert.equal(validateCustomTitle("aaaaa", ctx).ok, false);
    assert.equal(validateCustomTitle("test dummy", ctx).ok, false);
    assert.equal(validateCustomTitle("Hamza Idrees", ctx).ok, false);
    // Valid titles
    assert.equal(validateCustomTitle("Custom 3-Tier Corner Wall Shelf", ctx).ok, true);
    assert.equal(validateCustomTitle("Walnut & Mild Steel Serving Tray", ctx).ok, true);

    // Description rejections (too short, repeated chars, repeated words, dummy text, personal info)
    assert.equal(validateCustomDescription("short desc", ctx).ok, false);
    assert.equal(validateCustomDescription("aaaaaaaaaaaaaaaaaaaaaaaa", ctx).ok, false);
    assert.equal(validateCustomDescription("test test test test test test", ctx).ok, false);
    assert.equal(validateCustomDescription("shelf shelf shelf shelf shelf", ctx).ok, false);
    assert.equal(validateCustomDescription("03001234567 03001234567 123456", ctx).ok, false);
    // Valid workshop brief
    assert.equal(
      validateCustomDescription(
        "3-tier matte black corner shelf, 36x12 inches, 1.5mm mild steel with solid walnut shelves, quantity 2",
        ctx
      ).ok,
      true
    );

    // Hardened reference link rejects emails, localhost, and private IPs while accepting real public URLs
    assert.equal(sanitizeCustomReferenceLink("hamza@gmail.com").ok, false);
    assert.equal(sanitizeCustomReferenceLink("http://localhost:3000/img").ok, false);
    assert.equal(sanitizeCustomReferenceLink("http://127.0.0.1/design").ok, false);
    assert.equal(sanitizeCustomReferenceLink("https://192.168.1.5/photo").ok, false);
    assert.equal(sanitizeCustomReferenceLink("https://www.pinterest.com/pin/987654321/").ok, true);
  });

  it("enforces mandatory Reference Photo, Province -> City cross-check, policy checkbox, and strict validators on CustomDesignForm & API", () => {
    const formSrc = fs.readFileSync(path.resolve(process.cwd(), "app/custom-design/CustomDesignForm.js"), "utf8");
    const apiSrc = fs.readFileSync(path.resolve(process.cwd(), "app/api/custom-requests/route.js"), "utf8");

    assert.ok(
      formSrc.includes("validateCustomTitle") &&
        formSrc.includes("validateCustomDescription") &&
        formSrc.includes('id="cd-province"') &&
        formSrc.includes('id="cd-city"') &&
        formSrc.includes("validateCityInProvince") &&
        formSrc.includes('id="cd-upload-error"') &&
        formSrc.includes('id="cd-policy-agree"') &&
        formSrc.includes("images.length === 0"),
      "CustomDesignForm must make all design & contact sections mandatory with live integrity validation"
    );
    assert.ok(
      apiSrc.includes("validateCustomTitle") &&
        apiSrc.includes("validateCustomDescription") &&
        apiSrc.includes("validateCityInProvince") &&
        apiSrc.includes("referenceImgs.length === 0") &&
        apiSrc.includes("policyAgreed === false"),
      "POST /api/custom-requests must enforce all mandatory sections and strict workshop filters server-side"
    );
  });
});

describe("Unit 59: Customizable Custom Order Official Receipt Builder (Materials, Machinery/Electricity, Services & City Shipping)", () => {
  it("calculates itemized sections, city-based shipping, discount, grand total, 60/40 split, and round-trips cleanly in adminNotes", async () => {
    const {
      WORKSHOP_QUICK_PRESETS,
      createDefaultCustomReceipt,
      sanitizeCustomReceipt,
      calculateCustomReceiptTotals,
      composeAdminNotesWithReceipt,
      splitAdminNotesAndReceipt,
    } = await import("../lib/custom-receipt.js");

    // Quick workshop presets include pipes, welding rods, paint/oil, cutting/grinding discs, electricity, transport, services
    const allPresetNames = [
      ...WORKSHOP_QUICK_PRESETS.materials,
      ...WORKSHOP_QUICK_PRESETS.machinery,
      ...WORKSHOP_QUICK_PRESETS.services,
    ]
      .map((p) => p.name.toLowerCase())
      .join(" | ");
    for (const term of ["pipes", "welding rods", "paint", "oil", "cutting discs", "grinding", "electricity", "transport", "service"]) {
      assert.ok(allPresetNames.includes(term), `Missing workshop quick preset for ${term}`);
    }

    const draft = createDefaultCustomReceipt({ requestNo: "CR-261210-ABCD", city: "Islamabad, Islamabad Capital Territory" });
    assert.equal(draft.receiptNo, "MCR-261210-ABCD");
    assert.equal(draft.shippingCity, "Islamabad, Islamabad Capital Territory");
    assert.equal(draft.sections.length, 3);

    const customReceipt = sanitizeCustomReceipt(
      {
        receiptNo: "MCR-261210-ABCD",
        shippingCity: "Islamabad",
        shippingCost: 1500,
        discount: 500,
        estimatedDays: "6 working days",
        receiptNote: "1-year rust-proof warranty",
        sections: [
          {
            id: "materials",
            title: "Materials & Consumables",
            items: [
              { id: "1", name: "MS Pipes", unit: "ft", qty: 20, unitPrice: 180 }, // 3600
              { id: "2", name: "Welding Rods & Discs", unit: "set", qty: 1, unitPrice: 1400 }, // 1400
              { id: "blank", name: "", unit: "", qty: 0, unitPrice: 0 }, // dropped on save
            ],
          },
          {
            id: "machinery",
            title: "Machinery, Electricity & Expenses",
            items: [
              { id: "3", name: "Electricity & Welding Machine", unit: "hrs", qty: 4, unitPrice: 250 }, // 1000
              { id: "4", name: "Local Transport", unit: "trip", qty: 1, unitPrice: 500 }, // 500
            ],
          },
          {
            id: "services",
            title: "Workshop Service Charges",
            items: [{ id: "5", name: "Fabrication & Paint Service", unit: "job", qty: 1, unitPrice: 3500 }], // 3500
          },
        ],
      },
      { requestNo: "CR-261210-ABCD", fallbackCity: "Islamabad", dropEmptyRows: true }
    );

    const totals = calculateCustomReceiptTotals(customReceipt);
    assert.equal(totals.sections[0].items.length, 2, "Blank template row must be dropped on save");
    assert.equal(totals.sections[0].subtotal, 5000);
    assert.equal(totals.sections[1].subtotal, 1500);
    assert.equal(totals.sections[2].subtotal, 3500);
    assert.equal(totals.itemsSubtotal, 10000);
    assert.equal(totals.shippingCost, 1500);
    assert.equal(totals.discount, 500);
    assert.equal(totals.grandTotal, 11000);
    assert.equal(totals.advanceAmount, 6600); // 60%
    assert.equal(totals.balanceAmount, 4400); // 40%

    const encoded = composeAdminNotesWithReceipt("Will finish in 6 days", customReceipt);
    const decoded = splitAdminNotesAndReceipt(encoded);
    assert.equal(decoded.notes, "Will finish in 6 days");
    assert.equal(decoded.receipt.receiptNo, "MCR-261210-ABCD");
    assert.equal(decoded.receipt.shippingCost, 1500);
    assert.equal(decoded.receipt.sections.length, 3);

    // Backward compatibility with legacy plain-text adminNotes
    const plain = splitAdminNotesAndReceipt("Legacy workshop note only");
    assert.equal(plain.notes, "Legacy workshop note only");
    assert.equal(plain.receipt, null);
  });

  it("wires Admin Receipt Editor (without courier tracking ID), Official Receipt print page, Customer Portal & Email HTML receipt", () => {
    const read = (rel) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
    const adminClient = read("components/AdminCustomOrdersClient.js");
    const receiptSheet = read("components/CustomReceiptSheet.js");
    const receiptPage = read("app/admin/custom-orders/[id]/receipt/page.js");
    const customerPanel = read("components/CustomRequestOnlinePanel.js");
    const patchApi = read("app/api/custom-requests/[id]/route.js");
    const emailSrc = read("lib/email.js");

    assert.ok(
      adminClient.includes("WORKSHOP_QUICK_PRESETS") &&
        adminClient.includes("addCustomSection") &&
        adminClient.includes("Save & Send Official Receipt to Customer") &&
        adminClient.includes("rc-ship-cost-") &&
        !adminClient.includes('placeholder="Tracking #"'),
      "AdminCustomOrdersClient must provide customizable Receipt Editor with city shipping and NO courier tracking ID input"
    );
    assert.ok(
      receiptSheet.includes("ORIGINAL RECEIPT") &&
        receiptSheet.includes("Delivery / Shipping") &&
        !receiptSheet.includes("trackingNo"),
      "CustomReceiptSheet must render Metal Canvas ORIGINAL RECEIPT with city shipping and zero tracking clutter"
    );
    assert.ok(
      receiptPage.includes("CustomReceiptSheet") &&
        receiptPage.includes("PrintButton") &&
        customerPanel.includes("Download PDF") &&
        !customerPanel.includes("CustomReceiptSheet"),
      "Admin receipt route must render & print Official Metal Canvas Receipt while Customer tracker provides direct Download PDF without inline receipt clutter"
    );
    const pdfSrc = read("lib/receipt-pdf.js");
    assert.ok(
      patchApi.includes("sanitizeCustomReceipt") &&
        patchApi.includes("composeAdminNotesWithReceipt") &&
        pdfSrc.includes("ORIGINAL WORKSHOP RECEIPT") &&
        emailSrc.includes("generateCustomReceiptPdf") &&
        emailSrc.includes("splitAdminNotesAndReceipt"),
      "PATCH /api/custom-requests/[id] and sendCustomQuoteEmail must persist & email the itemized Original Receipt as an official PDF attachment"
    );
  });
});

describe("Unit 60: Custom Design Stage Pipeline, Admin 1-Click Approval & Easy Customer Tracking", () => {
  it("computes accurate 6-stage progress, customer guidance, and valid Admin 1-click transitions across the entire lifecycle", () => {
    assert.equal(CUSTOM_STAGE_STEPS.length, 6);

    // Stage 1: NEW brief -> prompt Admin to build Official Receipt
    const s1 = getCustomStageProgress({ status: "NEW", paymentStatus: "UNPAID", quotedPrice: null });
    assert.equal(s1.stepIndex, 0);
    assert.equal(s1.percent, 17);
    assert.equal(s1.adminAttention, true);
    assert.equal(s1.adminPrimaryAction?.actionType, "OPEN_RECEIPT");

    // Stage 2 -> Customer submitted 60% Bank Transfer TID -> Admin 1-click Verify & Start Production
    const s2Pending = getCustomStageProgress({
      status: "APPROVED",
      paymentStatus: "PENDING_VERIFICATION",
      quotedPrice: 20000,
    });
    assert.equal(s2Pending.adminAttention, true);
    assert.equal(s2Pending.adminPrimaryAction?.nextStatus, "IN_PRODUCTION");
    assert.equal(s2Pending.adminPrimaryAction?.nextPaymentStatus, "ADVANCE_PAID");
    assert.equal(
      validateCustomTransition({
        nextStatus: s2Pending.adminPrimaryAction.nextStatus,
        nextPaymentStatus: s2Pending.adminPrimaryAction.nextPaymentStatus,
      }),
      null
    );
    assert.equal(s2Pending.customerTone, "waiting");

    // Stage 4: IN_PRODUCTION -> Admin 1-click Mark Ready (40% balance due)
    const s4 = getCustomStageProgress({
      status: "IN_PRODUCTION",
      paymentStatus: "ADVANCE_PAID",
      quotedPrice: 20000,
    });
    assert.equal(s4.stepIndex, 3);
    assert.equal(s4.adminPrimaryAction?.nextStatus, "READY_FOR_BALANCE");
    assert.equal(
      validateCustomTransition({
        nextStatus: s4.adminPrimaryAction.nextStatus,
        nextPaymentStatus: s4.adminPrimaryAction.nextPaymentStatus,
      }),
      null
    );

    // Stage 5: Customer submitted 40% balance TID -> Admin 1-click Verify 40% & Complete
    const s5Pending = getCustomStageProgress({
      status: "READY_FOR_BALANCE",
      paymentStatus: "BALANCE_PENDING_VERIFICATION",
      quotedPrice: 20000,
    });
    assert.equal(s5Pending.adminAttention, true);
    assert.equal(s5Pending.adminPrimaryAction?.nextStatus, "COMPLETED");
    assert.equal(s5Pending.adminPrimaryAction?.nextPaymentStatus, "PAID");
    assert.equal(
      validateCustomTransition({
        nextStatus: s5Pending.adminPrimaryAction.nextStatus,
        nextPaymentStatus: s5Pending.adminPrimaryAction.nextPaymentStatus,
      }),
      null
    );

    // Stage 6: COMPLETED -> 100% complete
    const s6 = getCustomStageProgress({
      status: "COMPLETED",
      paymentStatus: "PAID",
      quotedPrice: 20000,
    });
    assert.equal(s6.percent, 100);
    assert.equal(s6.customerTone, "success");
    assert.equal(s6.adminPrimaryAction, null);

    // DECLINED -> reopen action available
    const declined = getCustomStageProgress({ status: "DECLINED", paymentStatus: "UNPAID" });
    assert.equal(declined.isDeclined, true);
    assert.equal(declined.adminPrimaryAction?.nextStatus, "NEW");
  });

  it("wires Admin readable stage controls, full custom track API fields, 1-click customer tracking & account progress bars", () => {
    const read = (rel) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
    const adminPage = read("app/admin/custom-orders/page.js");
    const adminClient = read("components/AdminCustomOrdersClient.js");
    const trackApi = read("app/api/orders/track/route.js");
    const trackPage = read("app/track/page.js");
    const trackClient = read("app/track/TrackOrderClient.js");
    const customerPanel = read("components/CustomRequestOnlinePanel.js");
    const accountClient = read("components/AccountOrdersClient.js");
    const formClient = read("app/custom-design/CustomDesignForm.js");

    assert.ok(
      adminPage.includes("stage-filter-bar") && adminPage.includes("ACTION_NEEDED"),
      "Admin Custom Orders page must render clickable stage filter pills with Needs Approval count"
    );
    assert.ok(
      adminClient.includes("CUSTOM_STAGE_STEPS") &&
        adminClient.includes("runQuickTransition") &&
        adminClient.includes("custom-readable-grid") &&
        adminClient.includes("admin-custom-search-bar"),
      "AdminCustomOrdersClient must provide visual 6-stage pipeline, 1-click approvals, readable grid, and search"
    );
    assert.ok(
      trackApi.includes("readyImage: cr.readyImage") &&
        trackApi.includes("referenceImgs: cr.referenceImgs") &&
        trackApi.includes("advanceAmount: cr.advanceAmount") &&
        trackApi.includes("balancePaymentRef: cr.balancePaymentRef"),
      "POST /api/orders/track must return complete custom request fields including finished photo, reference photos, and 60/40 details"
    );
    assert.ok(
      trackPage.includes("myCustomRequests") &&
        trackClient.includes("quick-track-bar") &&
        trackClient.includes("runLookup(initialOrderNo, initialContact)"),
      "/track must provide 1-click recent custom orders and auto-lookup when pre-filled"
    );
    assert.ok(
      customerPanel.includes("CUSTOM_STAGE_STEPS") &&
        customerPanel.includes("customer-status-banner") &&
        customerPanel.includes("Copy Request #") &&
        accountClient.includes("account-custom-mini-progress") &&
        formClient.includes("custom-confirm-code-box"),
      "Customer tracker, Account page, and Custom confirmation must provide clear stage progress and easy tracking"
    );
  });
});

function extractPdfText(pdfBuffer) {
  const raw = pdfBuffer.toString("latin1");
  const streams = [];
  const marker = "stream\n";
  let pos = 0;
  while (true) {
    const start = raw.indexOf(marker, pos);
    if (start === -1) break;
    const end = raw.indexOf("\nendstream", start + marker.length);
    if (end === -1) break;
    const compressed = pdfBuffer.subarray(start + marker.length, end);
    try {
      streams.push(zlib.inflateSync(compressed).toString("latin1"));
    } catch {
      streams.push(compressed.toString("latin1"));
    }
    pos = end + 10;
  }
  return streams
    .join("\n")
    .replace(/\\\(/g, "(")
    .replace(/\\\)/g, ")")
    .replace(/\\\\/g, "\\");
}

describe("Unit 61: Official PDF File Attachments on Customer & Admin Emails (No Open Details in Email Body)", () => {
  it("generates valid A4 Custom Original Receipt PDFs and Store Order Invoice PDFs with full itemized details", () => {
    const receipt = {
      receiptNo: "MCR-261210-9988",
      shippingCity: "Islamabad",
      shippingCost: 1800,
      discount: 300,
      estimatedDays: "6-8 working days",
      receiptNote: "1-year rust-proof powder-coat warranty.",
      sections: [
        {
          id: "materials",
          title: "Materials & Consumables",
          items: [
            { name: "MS Square Pipe 18-Gauge", unit: "ft", qty: 20, unitPrice: 250 },
            { name: "Welding Rods & Cutting Disc", unit: "lot", qty: 1, unitPrice: 1200 },
          ],
        },
        {
          id: "machinery",
          title: "Machinery, Electricity & Workshop Expenses",
          items: [{ name: "Electricity & Welding Machine Usage", unit: "hrs", qty: 5, unitPrice: 400 }],
        },
        {
          id: "services",
          title: "Fabrication & Workshop Service Charges",
          items: [{ name: "Fabrication & Finishing Labor", unit: "job", qty: 1, unitPrice: 3500 }],
        },
      ],
    };

    const customReq = {
      requestNo: "CR-261210-9988",
      name: "Bilal Ahmed",
      phone: "03001234567",
      email: "bilal@example.com",
      city: "Islamabad",
      itemType: "Custom Industrial Bookshelf",
      description: "5-tier matte black steel and walnut bookshelf 72x36x12 inches.",
      status: "QUOTED",
      paymentStatus: "UNPAID",
      quotedPrice: 13200,
      adminNotes: composeAdminNotesWithReceipt("Powder-coat matte black confirmed.", receipt),
      createdAt: "2026-12-10T10:00:00.000Z",
    };

    const customPdf = generateCustomReceiptPdf({ request: customReq, settings: DEFAULT_STORE });
    assert.ok(Buffer.isBuffer(customPdf) && customPdf.length > 800, "Custom receipt PDF must be a valid non-empty Buffer");
    assert.ok(customPdf.subarray(0, 8).toString("latin1").startsWith("%PDF-1.4"), "Must start with %PDF-1.4 header");
    assert.ok(customPdf.subarray(customPdf.length - 12).toString("latin1").includes("%%EOF"), "Must end with %%EOF");
    assert.equal(customReceiptPdfFilename(customReq), "MetalCanvas-Original-Receipt-CR-261210-9988.pdf");

    const customPdfText = extractPdfText(customPdf);
    assert.ok(
      customPdfText.includes("ORIGINAL WORKSHOP RECEIPT") &&
        customPdfText.includes("Bilal Ahmed") &&
        customPdfText.includes("MS Square Pipe 18-Gauge") &&
        customPdfText.includes("Electricity & Welding Machine Usage") &&
        customPdfText.includes("Fabrication & Finishing Labor") &&
        customPdfText.includes("Delivery / Shipping (Islamabad)") &&
        customPdfText.includes("Rs 13,200") &&
        customPdfText.includes("Stage 1: 60% Mandatory Advance"),
      "Custom Original Receipt PDF must contain full itemized sections, city delivery cost, grand total, and 60/40 schedule"
    );

    const storeOrder = {
      orderNo: "MC-261210-7766",
      name: "Ayesha Khan",
      phone: "03211234567",
      email: "ayesha@example.com",
      address: "House 12, Street 4, DHA Phase 5",
      city: "Lahore",
      province: "Punjab",
      paymentMethod: "COD",
      paymentStatus: "UNPAID",
      status: "CONFIRMED",
      subtotal: 9500,
      discount: 500,
      couponCode: "WELCOME",
      shipping: 0,
      total: 9000,
      items: [{ name: "Geometric Floating Corner Shelf", variantLabel: "Matte Black", quantity: 2, price: 4750 }],
      createdAt: "2026-12-10T11:00:00.000Z",
    };

    const orderPdf = generateOrderInvoicePdf({ order: storeOrder, settings: DEFAULT_STORE });
    assert.ok(Buffer.isBuffer(orderPdf) && orderPdf.length > 800, "Order invoice PDF must be a valid non-empty Buffer");
    assert.equal(orderInvoicePdfFilename(storeOrder), "MetalCanvas-Invoice-MC-261210-7766.pdf");

    const orderPdfText = extractPdfText(orderPdf);
    assert.ok(
      orderPdfText.includes("ORIGINAL ORDER INVOICE") &&
        orderPdfText.includes("Ayesha Khan") &&
        orderPdfText.includes("Geometric Floating Corner Shelf") &&
        orderPdfText.includes("Rs 9,000"),
      "Store Order Invoice PDF must include customer, items, and grand total"
    );
  });

  it("attaches official PDF files to BOTH Customer & Admin emails without dumping open receipt tables in email bodies", () => {
    const read = (rel) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
    const emailSrc = read("lib/email.js");
    const pdfRoute = read("app/api/custom-requests/[id]/pdf/route.js");

    assert.ok(
      emailSrc.includes("attachments = []") &&
        emailSrc.includes('contentType: "application/pdf"') &&
        emailSrc.includes("generateCustomReceiptPdf") &&
        emailSrc.includes("generateOrderInvoicePdf") &&
        emailSrc.includes("Official PDF Document Attached") &&
        emailSrc.includes("Admin Copy") &&
        !emailSrc.includes("<table style=") &&
        !emailSrc.includes("<ul>${itemLines}</ul>"),
      "lib/email.js must attach full PDFs for both Customer and Admin with concise email bodies (no inline itemized tables/lists)"
    );
    assert.ok(
      pdfRoute.includes("generateCustomReceiptPdf") &&
        pdfRoute.includes('"Content-Type": "application/pdf"') &&
        pdfRoute.includes("attachment; filename="),
      "GET /api/custom-requests/[id]/pdf must stream the official PDF with secure access checks"
    );
  });
});

describe("Unit 62: Fluid Responsive Viewport Containment (Mobile, Gmail WebView & Resized Displays)", () => {
  it("prevents horizontal clipping on Admin shell, Custom Order panels, Receipt sheets, buttons, and emails", () => {
    const read = (rel) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
    const css = read("app/globals.css");
    const adminClient = read("components/AdminCustomOrdersClient.js");
    const customerPanel = read("components/CustomRequestOnlinePanel.js");
    const emailSrc = read("lib/email.js");

    assert.ok(
      css.includes("grid-template-columns: 230px minmax(0, 1fr);") &&
        css.includes("grid-template-columns: 300px minmax(0, 1fr);") &&
        css.includes("grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr);") &&
        css.includes('input[type="file"]') &&
        css.includes("Fluid Viewport Containment") &&
        css.includes("overflow-wrap: anywhere;") &&
        !css.includes(".admin-shell {\n    grid-template-columns: 1fr;\n  }") &&
        !css.includes(".form-grid {\n    grid-template-columns: 1fr;\n  }") &&
        !css.includes(".contact-grid {\n    grid-template-columns: 1fr;\n  }"),
      "globals.css must enforce minmax(0, 1fr) grids site-wide (including Admin shell, form-grid, contact-grid, file inputs) with zero bare 1fr mobile overrides"
    );
    assert.ok(
      !adminClient.includes("minWidth: 200") &&
        !adminClient.includes("minWidth: 220") &&
        !customerPanel.includes("minWidth: 220"),
      "Admin and Customer custom panels must not use rigid inline minWidth values that overflow narrow displays"
    );
    assert.ok(
      emailSrc.includes("width:100%;max-width:600px;box-sizing:border-box") &&
        emailSrc.includes("word-break:break-all"),
      "Email layout and PDF attachment card must scale cleanly inside narrow mobile Gmail screens"
    );
  });
});

describe("Unit 63: Simplified Single-Active-Step Customer Tracker, Bank Receipt Upload & No Inline PDF View", () => {
  it("extracts customer-uploaded 60% advance and 40% balance receipt screenshots cleanly from messages", () => {
    const res = extractPaymentReceiptImages([
      {
        senderRole: "CUSTOMER",
        body: "Quote approved & 60% mandatory advance (Rs 12,000) submitted via Bank Transfer (IBFT-123) with payment receipt attached.",
        attachmentUrl: "/api/uploads/advance-slip.jpg",
      },
      {
        senderRole: "ADMIN",
        body: "60% verified, crafting started!",
        attachmentUrl: null,
      },
      {
        senderRole: "CUSTOMER",
        body: "Remaining 40% final balance (Rs 8,000) submitted via Bank Transfer (IBFT-456) with payment receipt attached.",
        attachmentUrl: "/api/uploads/balance-slip.png",
      },
    ]);
    assert.equal(res.advanceReceiptUrl, "/api/uploads/advance-slip.jpg");
    assert.equal(res.balanceReceiptUrl, "/api/uploads/balance-slip.png");
  });

  it("renders unified vertical accordion (active open, done green tick minimized), direct PDF download without inline sheet, and Bank receipt upload", () => {
    const read = (rel) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
    const customerPanel = read("components/CustomRequestOnlinePanel.js");
    const adminClient = read("components/AdminCustomOrdersClient.js");
    const actionApi = read("app/api/custom-requests/action/route.js");

    assert.ok(
      customerPanel.includes("vertical-stage-list") &&
        customerPanel.includes("vstep-item") &&
        customerPanel.includes("openStepKey") &&
        customerPanel.includes("Download PDF") &&
        !customerPanel.includes("CustomReceiptSheet") &&
        customerPanel.includes("Upload Bank Payment Receipt / Screenshot") &&
        customerPanel.includes("receiptImage"),
      "Customer tracker must use unified vertical single-active-step accordion, direct Download PDF only, and Bank receipt screenshot upload"
    );
    const accountPage = read("app/account/page.js");
    assert.ok(
      actionApi.includes("body.receiptImage") &&
        actionApi.includes("attachmentUrl: receiptAttachment") &&
        adminClient.includes("extractPaymentReceiptImages") &&
        adminClient.includes("View Uploaded 60% Bank Receipt") &&
        !accountPage.includes("SavedCardsManager"),
      "Action API must store uploaded payment receipt safely, Admin approval bar must display it, and /account must not render SavedCardsManager"
    );
  });
});

describe("Unit 64: Mandatory Bank Payment Receipt Upload (Reference No Removed)", () => {
  it("enforces mandatory receipt upload without Reference No / TID and parses bank refs cleanly", async () => {
    const { validateBankTransferInput, parseBankPaymentRef } = await import("../lib/payment-validation.js");

    const missingReceipt = validateBankTransferInput(
      { senderBank: "Meezan Bank", senderName: "Muhammad Ali", receiptImage: "" },
      { requireSenderDetails: true, requireReceipt: true, requireRef: false }
    );
    assert.equal(missingReceipt.ok, false);
    assert.ok(missingReceipt.fieldErrors.receiptImage, "Missing payment receipt must fail validation");
    assert.equal(missingReceipt.fieldErrors.paymentRef, undefined, "Reference No must not be required");

    const badUrl = validateBankTransferInput(
      { senderBank: "Meezan Bank", senderName: "Muhammad Ali", receiptImage: "https://evil.example/fake.png" },
      { requireSenderDetails: true, requireReceipt: true, requireRef: false }
    );
    assert.equal(badUrl.ok, false);
    assert.ok(badUrl.fieldErrors.receiptImage, "Non-upload external URLs must be rejected");

    const validLocal = validateBankTransferInput(
      { senderBank: "Meezan Bank", senderName: "Muhammad Ali", receiptImage: "/api/uploads/bank-slip-01.jpg" },
      { requireSenderDetails: true, requireReceipt: true, requireRef: false }
    );
    assert.equal(validLocal.ok, true);
    assert.equal(validLocal.formattedRef, "Meezan Bank · Muhammad Ali · Receipt: /api/uploads/bank-slip-01.jpg");

    const validCloud = validateBankTransferInput(
      {
        senderBank: "HBL (Habib Bank)",
        senderName: "Ayesha Khan",
        receiptImage: "https://res.cloudinary.com/demo/image/upload/v12345/receipt.webp",
      },
      { requireSenderDetails: true, requireReceipt: true, requireRef: false }
    );
    assert.equal(validCloud.ok, true);

    const parsedReceipt = parseBankPaymentRef(validLocal.formattedRef);
    assert.equal(parsedReceipt.summary, "Meezan Bank · Muhammad Ali");
    assert.equal(parsedReceipt.receiptUrl, "/api/uploads/bank-slip-01.jpg");

    const parsedLegacy = parseBankPaymentRef("Meezan Bank · Muhammad Ali · TID: IBFT-84920194");
    assert.equal(parsedLegacy.summary, "Meezan Bank · Muhammad Ali · TID: IBFT-84920194");
    assert.equal(parsedLegacy.receiptUrl, "");

    assert.deepEqual(parseBankPaymentRef(""), { summary: "", receiptUrl: "" });
  });

  it("removes Reference No input and enforces mandatory receipt upload across Checkout, Custom Orders, APIs, Admin views, and PDFs", async () => {
    const read = (rel) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
    const checkout = read("app/checkout/CheckoutForm.js");
    const ordersApi = read("app/api/orders/route.js");
    const orderService = read("lib/order-service.js");
    const customPanel = read("components/CustomRequestOnlinePanel.js");
    const customActionApi = read("app/api/custom-requests/action/route.js");
    const adminOrders = read("app/admin/orders/page.js");
    const adminOverview = read("app/admin/page.js");
    const adminInvoice = read("app/admin/orders/[id]/invoice/page.js");
    const orderPage = read("app/order/[orderNo]/page.js");
    const trackClient = read("app/track/TrackOrderClient.js");

    assert.ok(
      checkout.includes('id="co-pay-receipt"') &&
        checkout.includes("requireReceipt: true, requireRef: false") &&
        checkout.includes('id="co-sender-bank"') &&
        checkout.includes('id="co-sender-name"') &&
        checkout.includes('id="co-copy-bank-account"') &&
        !checkout.includes('id="co-payref"') &&
        !checkout.includes("Bank Transfer Reference / IBFT / Raast TID"),
      "Store Checkout must remove Reference No input, require payment receipt upload, and keep sender bank/title/copy account intact"
    );
    assert.ok(
      ordersApi.includes("receiptImage: body.receiptImage") &&
        orderService.includes("requireReceipt: true, requireRef: false"),
      "Orders API and Order Service must enforce mandatory receipt upload for BANK orders"
    );
    assert.ok(
      customPanel.includes("requireReceipt: true, requireRef: false") &&
        !customPanel.includes("Bank Transfer Reference / IBFT / Raast TID") &&
        customActionApi.includes("requireReceipt: true, requireRef: false"),
      "Custom Orders UI & action API must remove Reference No input and require payment receipt upload"
    );
    for (const [label, src] of [
      ["admin/orders", adminOrders],
      ["admin overview", adminOverview],
      ["admin invoice", adminInvoice],
      ["order confirmation", orderPage],
      ["track client", trackClient],
    ]) {
      assert.ok(src.includes("parseBankPaymentRef"), `${label} must parse bank payment refs to avoid raw receipt URLs`);
    }

    const { generateOrderInvoicePdf } = await import("../lib/receipt-pdf.js");
    const pdfBuf = generateOrderInvoicePdf({
      order: {
        orderNo: "MC-261210-RCPT01",
        name: "Muhammad Ali",
        phone: "03001234567",
        email: "ali@example.com",
        address: "House 12, Street 4, DHA Phase 5",
        city: "Lahore",
        province: "Punjab",
        paymentMethod: "BANK",
        paymentStatus: "PENDING_VERIFICATION",
        status: "PENDING",
        paymentRef: "Meezan Bank · Muhammad Ali · Receipt: /api/uploads/slip-99.jpg",
        subtotal: 8500,
        shipping: 250,
        total: 8750,
        items: [{ name: "Corner Shelf", quantity: 1, price: 8500 }],
      },
    });
    const pdfText = extractPdfText(pdfBuf);
    assert.ok(pdfText.includes("Receipt Attached"), "Store Order PDF must print clean '(Receipt Attached)'");
    assert.ok(!pdfText.includes("/api/uploads/slip-99.jpg"), "Store Order PDF must not print raw receipt URL path");
  });
});

describe("Unit 65: Single-Line Right-to-Left Moving Top Announcement Bar", () => {
  it("renders a single-line seamless right-to-left scrolling announcement ticker with hover-pause and zero horizontal overflow", () => {
    const read = (rel) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
    const headerSrc = read("components/Header.js");
    const css = read("app/globals.css");

    assert.ok(
      headerSrc.includes('className="announce"') &&
        headerSrc.includes('className="announce-viewport"') &&
        headerSrc.includes('className="announce-track"') &&
        headerSrc.includes('className="announce-group"') &&
        headerSrc.includes('className="announce-group announce-dup"') &&
        headerSrc.includes(".replace(/\\s*\\r?\\n+\\s*/g"),
      "Header must render dual-group seamless single-line announcement ticker and flatten any newline breaks"
    );
    assert.ok(
      css.includes("@keyframes announce-marquee") &&
        css.includes("transform: translate3d(-50%, 0, 0);") &&
        css.includes("animation: announce-marquee") &&
        css.includes("white-space: nowrap;") &&
        css.includes("animation-play-state: paused;") &&
        css.includes(".announce-viewport"),
      "globals.css must animate the top announcement bar continuously right-to-left on a single line with pause-on-hover and edge fade"
    );
  });
});

describe("Unit 66: Mandatory Login Before Custom Design & Admin External/Facebook Order Receipt Creator", () => {
  it("redirects unauthenticated users from /custom-design to /login with create-account CTA and blocks guest POST /api/custom-requests with 401", () => {
    const read = (rel) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
    const pageSrc = read("app/custom-design/page.js");
    const formSrc = read("app/custom-design/CustomDesignForm.js");
    const apiSrc = read("app/api/custom-requests/route.js");
    const loginPage = read("app/login/page.js");
    const registerPage = read("app/register/page.js");
    const authForm = read("components/AuthForm.js");

    assert.ok(
      pageSrc.includes('import { redirect } from "next/navigation"') &&
        pageSrc.includes("if (!user)") &&
        pageSrc.includes("reason=custom-design"),
      "/custom-design must check getCurrentUser() and redirect guests to /login?next=/custom-design&reason=custom-design"
    );
    assert.ok(
      apiSrc.includes("if (!user)") &&
        apiSrc.includes("Please log in or create an account before submitting a custom design request.") &&
        apiSrc.includes(", 401)"),
      "POST /api/custom-requests must strictly reject unauthenticated submissions with 401"
    );
    assert.ok(
      formSrc.includes("status === 401") && formSrc.includes("/login?next=/custom-design&reason=custom-design"),
      "CustomDesignForm must redirect smoothly to login on 401"
    );
    assert.ok(
      loginPage.includes("customDesignRequired") &&
        registerPage.includes("customDesignRequired") &&
        authForm.includes('id="custom-design-login-notice"') &&
        authForm.includes('id="custom-design-create-account-cta"') &&
        authForm.includes('id="register-custom-design-notice"'),
      "Login, Register, and AuthForm must display clear Custom Design login/register context while preserving next=/custom-design"
    );
  });

  it("supports creating, persisting, filtering, and generating Official A4 PDFs for Facebook and external off-site orders", async () => {
    const {
      EXTERNAL_ORDER_SOURCES,
      sanitizeOrderSource,
      orderSourceLabel,
      getCustomOrderSource,
      sanitizeCustomReceipt,
      composeAdminNotesWithReceipt,
      splitAdminNotesAndReceipt,
    } = await import("../lib/custom-receipt.js");

    assert.ok(EXTERNAL_ORDER_SOURCES.some((s) => s.id === "FACEBOOK"));
    assert.equal(sanitizeOrderSource("facebook"), "FACEBOOK");
    assert.equal(sanitizeOrderSource("invalid-src", "FACEBOOK"), "FACEBOOK");
    assert.equal(orderSourceLabel("FACEBOOK"), "Facebook");

    const fbReceipt = sanitizeCustomReceipt(
      {
        orderSource: "FACEBOOK",
        deliveryAddress: "House 8, Model Town",
        shippingCity: "Lahore, Punjab",
        shippingCost: 500,
        sections: [
          {
            id: "materials",
            title: "Materials & Consumables",
            items: [{ name: "MS Square Pipe 18-Gauge", unit: "ft", qty: 40, unitPrice: 250 }],
          },
          {
            id: "services",
            title: "Fabrication & Workshop Service Charges",
            items: [{ name: "Welding & Powder Coating", unit: "job", qty: 1, unitPrice: 4000 }],
          },
        ],
      },
      { requestNo: "CR-261216-FB01", fallbackCity: "Lahore, Punjab", dropEmptyRows: true }
    );
    assert.equal(fbReceipt.orderSource, "FACEBOOK");
    assert.equal(fbReceipt.deliveryAddress, "House 8, Model Town");

    const encodedNotes = composeAdminNotesWithReceipt("Ordered via Facebook page inbox.", fbReceipt);
    const decoded = splitAdminNotesAndReceipt(encodedNotes);
    assert.equal(decoded.receipt.orderSource, "FACEBOOK");
    assert.equal(decoded.receipt.deliveryAddress, "House 8, Model Town");
    assert.equal(getCustomOrderSource({ adminNotes: encodedNotes }), "FACEBOOK");
    assert.equal(getCustomOrderSource({ adminNotes: null }), "WEBSITE");

    const fbPdf = generateCustomReceiptPdf({
      request: {
        requestNo: "CR-261216-FB01",
        name: "Kamran Tariq",
        phone: "03001234567",
        email: "",
        city: "Lahore, Punjab",
        itemType: "Custom Wall Metal Rack",
        description: "6ft wall metal rack ordered via Facebook.",
        status: "QUOTED",
        paymentStatus: "UNPAID",
        quotedPrice: 14500,
        adminNotes: encodedNotes,
        createdAt: "2026-12-16T04:00:00.000Z",
      },
      settings: DEFAULT_STORE,
    });
    const fbPdfText = extractPdfText(fbPdf);
    assert.ok(
      fbPdfText.includes("Order Source: Facebook") &&
        fbPdfText.includes("Address: House 8, Model Town") &&
        fbPdfText.includes("Rs 14,500") &&
        !fbPdfText.includes("Email: "),
      "External Facebook order PDF must display Order Source, address, and grand total while cleanly omitting blank email"
    );

    const read = (rel) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
    const extApi = read("app/api/admin/custom-orders/route.js");
    const extUi = read("components/AdminExternalOrderCreator.js");
    const adminClient = read("components/AdminCustomOrdersClient.js");
    const emailSrc = read("lib/email.js");
    const trackApi = read("app/api/orders/track/route.js");

    assert.ok(
      extApi.includes("requireAdmin()") &&
        extApi.includes("prisma.customRequest.create") &&
        extApi.includes("sanitizeCustomReceipt") &&
        extApi.includes("validateCustomTransition") &&
        extApi.includes("composeAdminNotesWithReceipt"),
      "POST /api/admin/custom-orders must be admin-only and persist full external order + Official Receipt into PostgreSQL"
    );
    assert.ok(
      extUi.includes('id="save-external-order-receipt"') &&
        extUi.includes("/api/admin/custom-orders") &&
        adminClient.includes('id="open-external-receipt-creator"') &&
        adminClient.includes("AdminExternalOrderCreator") &&
        adminClient.includes("badge-source-external"),
      "Admin Custom Orders must render the External/Facebook Order & Receipt Editor and source badges/filters"
    );
    assert.ok(
      emailSrc.includes("hasCustomerEmail") && trackApi.includes("cleanContact && cr.email"),
      "Email automation and Order Tracking must safely support external orders created without a customer email"
    );
  });
});

describe("Unit 67: Completed Custom Projects Showcase (Admin Portal Manager + Custom Design Bottom Gallery)", () => {
  it("validates, sanitizes, filters, and persists completed custom projects safely", async () => {
    const {
      validateShowcaseInput,
      parseShowcaseItems,
      getPublishedShowcaseItems,
    } = await import("../lib/custom-showcase-core.js");

    assert.equal(validateShowcaseInput({ title: "Hi", details: "Valid details", images: ["/api/uploads/a.jpg"] }).ok, false);
    assert.equal(validateShowcaseInput({ title: "Steel Rack", details: "bad", images: ["/api/uploads/a.jpg"] }).ok, false);
    assert.equal(validateShowcaseInput({ title: "Steel Rack", details: "Heavy duty rack", images: [] }).ok, false);
    assert.equal(
      validateShowcaseInput({ title: "Steel Rack", details: "Heavy duty rack", images: ["javascript:alert(1)"] }).ok,
      false
    );

    const valid = validateShowcaseInput({
      title: "Custom 5-Tier Metal & Walnut Bookshelf",
      details: "Crafted in 18-gauge mild steel with matte black powder coating and walnut shelves.",
      images: ["/api/uploads/shelf-1.jpg", "https://res.cloudinary.com/demo/image/upload/v1/shelf-2.webp"],
      dimensions: "6ft x 3ft x 12in",
      material: "Mild Steel & Wood",
      finish: "Matte Black",
      city: "Lahore",
      price: 22500,
      published: true,
    });
    assert.equal(valid.ok, true);
    assert.equal(valid.item.images.length, 2);
    assert.equal(valid.item.price, 22500);

    const hidden = validateShowcaseInput({
      title: "Draft Hidden Gate",
      details: "Work in progress custom courtyard metal gate.",
      images: ["/api/uploads/gate.jpg"],
      published: false,
    });
    assert.equal(hidden.ok, true);

    const parsed = parseShowcaseItems(JSON.stringify([valid.item, hidden.item, { bad: true }]));
    assert.equal(parsed.length, 2);
    const pub = getPublishedShowcaseItems(parsed);
    assert.equal(pub.length, 1);
    assert.equal(pub[0].title, "Custom 5-Tier Metal & Walnut Bookshelf");
  });

  it("wires Admin Showcase CRUD API, Admin Portal Manager, and bottom showcase gallery on /custom-design", () => {
    const read = (rel) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
    const apiSrc = read("app/api/admin/custom-showcase/route.js");
    const adminMgr = read("components/AdminCustomShowcaseManager.js");
    const adminClient = read("components/AdminCustomOrdersClient.js");
    const adminPage = read("app/admin/custom-orders/page.js");
    const customPage = read("app/custom-design/page.js");
    const customForm = read("app/custom-design/CustomDesignForm.js");
    const gallery = read("components/CustomShowcaseGallery.js");

    assert.ok(
      apiSrc.includes("requireAdmin()") &&
        apiSrc.includes("export async function GET") &&
        apiSrc.includes("export async function POST") &&
        apiSrc.includes("export async function PATCH") &&
        apiSrc.includes("export async function DELETE") &&
        apiSrc.includes("saveCustomShowcaseItems"),
      "Admin custom showcase API must provide admin-guarded GET/POST/PATCH/DELETE handlers"
    );
    assert.ok(
      adminMgr.includes('id="admin-custom-showcase-panel"') &&
        adminMgr.includes('id="save-showcase-item"') &&
        adminMgr.includes("/api/admin/custom-showcase") &&
        adminClient.includes('id="open-custom-showcase-manager"') &&
        adminClient.includes("AdminCustomShowcaseManager") &&
        adminClient.includes("+ Add to Showcase") &&
        adminPage.includes("getCustomShowcaseItems"),
      "Admin Portal (/admin/custom-orders) must allow adding, editing, hiding, deleting, and promoting completed custom products"
    );
    assert.ok(
      customPage.includes("getCustomShowcaseItems({ publishedOnly: true })") &&
        customPage.includes("<CustomShowcaseGallery items={showcaseItems} />") &&
        gallery.includes('id="custom-completed-showcase"') &&
        gallery.includes("custom-showcase-lightbox") &&
        gallery.includes("mc:prefill-custom-title") &&
        customForm.includes("mc:prefill-custom-title"),
      "/custom-design must render the Completed Custom Projects Showcase at the bottom with lightbox inspection and Request Similar prefill"
    );
  });
});

describe("Unit 68: External Receipt Order No & Inline Tracking Inside Custom Design Page", () => {
  it("validates, normalizes, and auto-suggests channel-prefixed Order Numbers cleanly", async () => {
    const { generateSuggestedOrderNo, validateExternalOrderNo } = await import("../lib/custom-receipt.js");

    assert.equal(validateExternalOrderNo("").ok, true);
    assert.equal(validateExternalOrderNo("").value, "");
    assert.equal(validateExternalOrderNo("fb 1001").ok, true);
    assert.equal(validateExternalOrderNo("fb 1001").value, "FB-1001");
    assert.equal(validateExternalOrderNo("MC_FB_2026_09").value, "MC-FB-2026-09");
    assert.equal(validateExternalOrderNo("ab").ok, false);
    assert.equal(validateExternalOrderNo("FB@1001!").ok, false);
    assert.equal(validateExternalOrderNo("-FB1001-").ok, false);

    const fbNo = generateSuggestedOrderNo("FACEBOOK", new Date("2026-12-16T00:00:00Z"));
    const igNo = generateSuggestedOrderNo("INSTAGRAM", new Date("2026-12-16T00:00:00Z"));
    assert.ok(fbNo.startsWith("FB-261216-") && validateExternalOrderNo(fbNo).ok);
    assert.ok(igNo.startsWith("IG-261216-") && validateExternalOrderNo(igNo).ok);
  });

  it("wires Order No input in External Receipt Editor, uniqueness check in API, non-CR tracking lookup, and inline tracker on /custom-design", () => {
    const read = (rel) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
    const extUi = read("components/AdminExternalOrderCreator.js");
    const extApi = read("app/api/admin/custom-orders/route.js");
    const trackApi = read("app/api/orders/track/route.js");
    const customPage = read("app/custom-design/page.js");
    const tracker = read("components/CustomDesignOrderTracker.js");

    assert.ok(
      extUi.includes('id="ext-order-no"') &&
        extUi.includes('id="ext-generate-order-no"') &&
        extUi.includes('id="external-copy-order-no"') &&
        extUi.includes("orderNo: orderNoCheck.value"),
      "AdminExternalOrderCreator must provide editable Order No input, Generate New button, and Copy Order No button"
    );
    assert.ok(
      extApi.includes("validateExternalOrderNo") &&
        extApi.includes("body.orderNo") &&
        /,\s*409\b/.test(extApi),
      "POST /api/admin/custom-orders must validate optional Order No and prevent duplicates with 409"
    );
    assert.ok(
      !trackApi.includes('if (cleanNo.startsWith("CR-"))') &&
        trackApi.includes("prisma.customRequest.findUnique") &&
        trackApi.includes("getCurrentUser"),
      "POST /api/orders/track must look up ANY external/custom Order No (not just CR-*) with logged-in owner/admin support"
    );
    assert.ok(
      customPage.includes("<CustomDesignOrderTracker") &&
        tracker.includes("Track Your Order") &&
        !/facebook/i.test(tracker) &&
        tracker.includes('id="cd-track-order-no"') &&
        tracker.includes('id="cd-track-submit"') &&
        tracker.includes("<CustomRequestOnlinePanel"),
      "/custom-design must include clean 'Track Your Order' inline tracker (without Facebook wording) rendering live CustomRequestOnlinePanel"
    );
  });
});

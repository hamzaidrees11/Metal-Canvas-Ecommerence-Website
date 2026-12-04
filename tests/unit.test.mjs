/**
 * UNIT TEST SUITE — Metal Canvas E-Commerce Platform
 * Covers every pure business-logic helper, parser, validator, CMS deep-merger,
 * pricing/shipping/coupon calculator, security URL guard, and rate limiter.
 *
 * Run: npm run test:unit
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_STORE,
  PROVINCES,
  ORDER_STATUSES,
  CUSTOM_ITEM_TYPES,
  CUSTOM_FINISHES,
  CUSTOM_STATUSES,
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
  computeCouponDiscount,
  isAllowedUploadUrl,
  isSafeMediaUrl,
} from "../lib/store.js";

import { DEFAULT_SITE_CONTENT, THEME_PRESETS, mergeSiteContent } from "../lib/site-content-defaults.js";
import { parseProductInput } from "../lib/catalog-validation.js";
import { checkRateLimit, getClientIp, resetRateLimitKey } from "../lib/rate-limit-core.js";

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
    assert.equal(shippingFor(1000, 0, 300), 0); // threshold 0 => always free
  });
});

describe("Unit 2: Promo / Coupon Discount Engine (lib/store.js)", () => {
  it("computes percentage discount accurately with rounding", () => {
    const c = { active: true, type: "PERCENT", value: 10, minOrder: 3000 };
    assert.equal(computeCouponDiscount(c, 10000), 1000);
    assert.equal(computeCouponDiscount(c, 4555), 456);
    assert.equal(computeCouponDiscount(c, 2999), 0); // below minOrder
  });

  it("computes fixed PKR discount and never exceeds subtotal", () => {
    const c = { active: true, type: "FIXED", value: 500, minOrder: 0 };
    assert.equal(computeCouponDiscount(c, 5000), 500);
    assert.equal(computeCouponDiscount(c, 300), 300); // capped at subtotal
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
    assert.equal(isValidPakPhone("04235761234"), false); // Lahore landline, not mobile 03xx
    assert.equal(isValidPakPhone("0300123456"), false); // 10 digits
    assert.equal(isValidPakPhone("030012345678"), false); // 12 digits
    assert.equal(isValidPakPhone("0300abc4567"), false);
  });

  it("normalizes local 03xx and +923xx to matching 923xx format for guest order tracking", () => {
    assert.equal(normalizePakPhone("0300-1234567"), "923001234567");
    assert.equal(normalizePakPhone("+92 300 1234567"), "923001234567");
    assert.equal(normalizePakPhone("923001234567"), "923001234567");
  });
});

describe("Unit 4: Slugs, Constants & Payment Methods", () => {
  it("slugifies category and product names cleanly", () => {
    assert.equal(slugify("Decorative Shelves"), "decorative-shelves");
    assert.equal(slugify("  Bismillah Calligraphy — Gold Frame! "), "bismillah-calligraphy-gold-frame");
    assert.equal(slugify("Stands & Tabletop Decor"), "stands-tabletop-decor");
  });

  it("builds dynamic payment methods using Admin Store Settings", () => {
    const methods = buildPaymentMethods({
      jazzcashNote: "Custom JC 0311-9999999",
      easypaisaNote: "Custom EP 0345-8888888",
      bankNote: "HBL IBAN PK00",
    });
    assert.equal(methods.length, 4);
    assert.equal(methods.find((m) => m.id === "COD").needsRef, false);
    assert.equal(methods.find((m) => m.id === "JAZZCASH").note, "Custom JC 0311-9999999");
    assert.equal(methods.find((m) => m.id === "EASYPAISA").needsRef, true);
    assert.equal(methods.find((m) => m.id === "BANK").note, "HBL IBAN PK00");
    assert.equal(paymentLabel("COD"), "Cash on Delivery");
    assert.equal(paymentLabel("UNKNOWN"), "UNKNOWN");
  });

  it("exposes complete Pakistan provinces, order statuses & custom design studio lists", () => {
    assert.equal(PROVINCES.length, 7);
    assert.deepEqual(ORDER_STATUSES, ["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"]);
    assert.ok(CUSTOM_ITEM_TYPES.includes("Decorative Shelf / Wall Rack"));
    assert.ok(CUSTOM_FINISHES.includes("Steel + Solid Walnut Wood"));
    assert.deepEqual(CUSTOM_STATUSES, ["NEW", "QUOTED", "APPROVED", "IN_PRODUCTION", "COMPLETED", "DECLINED"]);
    assert.ok(DEFAULT_STORE.storeName);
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
        { label: "", price: 5000, stock: 2 }, // invalid empty label
        { label: "Free broken", price: 0, stock: 2 }, // invalid zero price
      ])
    );
    assert.equal(variants.length, 2);
    assert.equal(variants[0].price, 8900);
    assert.equal(variants[0].comparePrice, 10500);
    assert.equal(variants[1].comparePrice, null); // comparePrice <= price stripped!
    assert.equal(variants[1].stock, 0); // negative stock clamped to 0!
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

    // Different key remains unaffected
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

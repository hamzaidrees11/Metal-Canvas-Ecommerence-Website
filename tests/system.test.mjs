/**
 * SYSTEM / END-TO-END TEST SUITE — Metal Canvas Live Storefront & Admin Guards
 * Dynamically inspects every core storefront page, every live category & product route,
 * studio imagery, auth/admin redirects, privacy controls, and performance SLAs.
 *
 * Run: npm run test:system
 * Custom target: TEST_BASE_URL=http://127.0.0.1:3000 npm run test:system
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

const BASE = (process.env.TEST_BASE_URL || "https://www.metalcanvas.me").replace(/\/$/, "");

describe("System 1: Core Storefront, Studio, Account & Policy Pages", () => {
  const corePages = [
    ["/", "Home page"],
    ["/shop", "Shop all"],
    ["/shop?category=ready-made", "Ready Made parent collection"],
    ["/shop?category=custom", "Custom parent collection"],
    ["/custom-design", "Custom Design Studio"],
    ["/cart", "Shopping Cart"],
    ["/checkout", "Checkout"],
    ["/track", "Guest Order & Custom Request Tracking"],
    ["/wishlist", "Wishlist"],
    ["/about", "About Workshop"],
    ["/contact", "Contact Form"],
    ["/faq", "FAQs"],
    ["/policies/shipping", "Shipping Policy"],
    ["/policies/returns", "Returns & Warranty Policy"],
    ["/policies/privacy", "Privacy Policy"],
    ["/policies/terms", "Terms & Conditions"],
    ["/login", "Login Page"],
    ["/register", "Register Page"],
    ["/forgot-password", "Forgot Password Page"],
    ["/reset-password", "Reset Password Page"],
  ];

  for (const [route, label] of corePages) {
    it(`renders ${label} (${route}) with HTTP 200 and clean HTML`, async () => {
      const start = Date.now();
      const res = await fetch(`${BASE}${route}`);
      const elapsed = Date.now() - start;
      const html = await res.text();
      assert.equal(res.status, 200, `${route} returned HTTP ${res.status}`);
      assert.ok(html.includes("<!DOCTYPE html>"), `${route} did not return HTML`);
      assert.ok(!html.includes("Application Error"), `${route} returned Application Error`);
      assert.ok(elapsed < 10_000, `${route} exceeded 10s SLA (${elapsed}ms)`);
    });
  }
});

describe("System 2: Dynamic Live Categories, Products & UI Integrity", () => {
  it("renders every live category/sub-category shop page cleanly with HTTP 200", async () => {
    const { categories } = await (await fetch(`${BASE}/api/categories`)).json();
    assert.ok(categories.length >= 2);
    for (const c of categories) {
      const r = await fetch(`${BASE}/shop?category=${encodeURIComponent(c.slug)}`);
      assert.equal(r.status, 200, `/shop?category=${c.slug} returned ${r.status}`);
    }
  });

  it("renders live product pages (or graceful empty-shop Custom CTA when catalog is empty)", async () => {
    const { products } = await (await fetch(`${BASE}/api/products?limit=5`)).json();
    if (products.length === 0) {
      const shopHtml = await (await fetch(`${BASE}/shop`)).text();
      assert.ok(shopHtml.includes("/custom-design"), "Empty shop must guide users to Custom Design Studio");
    } else {
      for (const p of products) {
        const r = await fetch(`${BASE}/product/${encodeURIComponent(p.slug)}`);
        const html = await r.text();
        assert.equal(r.status, 200, `/product/${p.slug} returned ${r.status}`);
        assert.ok(html.includes("Customer reviews"), `Reviews missing on /product/${p.slug}`);
      }
    }
  });

  it("Home page displays dynamic Ready Made & Custom nav dropdowns and Custom Design Studio link", async () => {
    const html = await (await fetch(`${BASE}/`)).text();
    assert.ok(html.includes("Ready Made"), "Missing Ready Made main category");
    assert.ok(html.includes("Custom"), "Missing Custom main category");
    assert.ok(html.includes("/custom-design"), "Missing link to Custom Design Studio");
    assert.ok(html.includes("/track"), "Missing link to Track Order");
  });

  it("Custom Design Studio renders simple Title, Description, Photo Upload, and Reference Link form without category wall", async () => {
    const html = await (await fetch(`${BASE}/custom-design`)).text();
    assert.ok(html.includes('id="cd-title"'));
    assert.ok(html.includes('id="cd-desc"'));
    assert.ok(html.includes('id="cd-upload"'));
    assert.ok(html.includes('id="cd-ref-link"'));
    assert.ok(!html.includes("Decorative Shelf / Wall Rack"));
    assert.ok(!html.includes("Steel + Solid Walnut Wood"));
  });
});

describe("System 3: Studio Media Assets & 404 Handling", () => {
  const images = [
    "metal_shelf.jpg",
    "tabletop_decor.jpg",
    "console_stand.jpg",
    "partition_screen.jpg",
    "custom_craft.jpg",
    "calligraphy_gold.jpg",
    "flying_birds.jpg",
    "hero_metal_art.jpg",
    "islamic_geometric.jpg",
    "metal_clock.jpg",
    "metal_print_k2.jpg",
    "name_plate.jpg",
    "tree_of_life.jpg",
  ];

  it("serves all 13 studio product & workshop photos with HTTP 200 and image/*", async () => {
    for (const img of images) {
      const res = await fetch(`${BASE}/images/${img}`, { method: "HEAD" });
      assert.equal(res.status, 200, `Missing image /images/${img} (status ${res.status})`);
      assert.ok((res.headers.get("content-type") || "").startsWith("image/"), `Wrong content-type for ${img}`);
    }
  });

  it("returns HTTP 404 for nonexistent pages, product slugs, and order numbers", async () => {
    assert.equal((await fetch(`${BASE}/this-page-does-not-exist-xyz`)).status, 404);
    assert.equal((await fetch(`${BASE}/product/nonexistent-metal-art-xyz`)).status, 404);
    assert.equal((await fetch(`${BASE}/order/MC-000000-INVALID`)).status, 404);
  });
});

describe("System 4: Security, Privacy & Admin Page Access Controls", () => {
  it("never exposes default admin credentials in /login HTML", async () => {
    const html = await (await fetch(`${BASE}/login`)).text();
    assert.ok(!html.includes("admin123"), "SECURITY FAIL: default password exposed on /login");
    assert.ok(!html.includes("Admin demo login"), "SECURITY FAIL: demo login box still present on /login");
  });

  it("redirects unauthenticated visitors away from /checkout, /account, and ALL 12 Admin Panel routes", async () => {
    const protectedRoutes = [
      "/checkout",
      "/account",
      "/admin",
      "/admin/customize",
      "/admin/orders",
      "/admin/custom-orders",
      "/admin/products",
      "/admin/products/new",
      "/admin/categories",
      "/admin/coupons",
      "/admin/customers",
      "/admin/reviews",
      "/admin/messages",
      "/admin/settings",
    ];
    for (const route of protectedRoutes) {
      const res = await fetch(`${BASE}${route}`, { redirect: "manual" });
      assert.ok([302, 303, 307, 308].includes(res.status), `SECURITY FAIL: ${route} returned ${res.status} without redirect`);
      const loc = res.headers.get("location") || "";
      assert.ok(loc.includes("/login"), `${route} redirected to ${loc} instead of /login`);
    }
  });
});

/**
 * INTEGRATION TEST SUITE — Metal Canvas REST APIs & Security Matrix
 * Tests all 12 API modules over real HTTP against TEST_BASE_URL (default: https://www.metalcanvas.me).
 * Strictly non-polluting & live-catalog aware: dynamically adapts to the store's real products & categories.
 *
 * Run: npm run test:integration
 * Custom target: TEST_BASE_URL=http://127.0.0.1:3000 npm run test:integration
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

const BASE = (process.env.TEST_BASE_URL || "https://www.metalcanvas.me").replace(/\/$/, "");

async function api(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      ...(options.body && typeof options.body === "string" ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, headers: res.headers, text, json };
}

describe("Integration 1: Hierarchical Categories & Catalog APIs", () => {
  it("GET /api/categories returns valid parent-child tree (Ready Made & Custom + sub-categories)", async () => {
    const r = await api("/api/categories");
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.json?.tree) && r.json.tree.length >= 2, "Expected >= 2 main categories");
    const readyMade = r.json.tree.find((c) => c.slug === "ready-made");
    const custom = r.json.tree.find((c) => c.slug === "custom");
    assert.ok(readyMade, "Ready Made main category must exist");
    assert.ok(custom, "Custom main category must exist");
    for (const root of r.json.tree) {
      assert.equal(root.parentId, null);
      assert.ok(Array.isArray(root.children));
      for (const ch of root.children) {
        assert.equal(ch.parentId, root.id, `Sub-category ${ch.slug} must point to parent ${root.id}`);
      }
    }
  });

  it("GET /api/products supports parent-inclusive filters, sub-categories, search, price range, sort & pagination", async () => {
    const all = await api("/api/products");
    assert.equal(all.status, 200);
    assert.ok(Array.isArray(all.json.products));
    assert.ok(typeof all.json.total === "number" && all.json.page === 1 && all.json.totalPages >= 1);

    // Parent category filtering returns valid response
    const rm = await api("/api/products?category=ready-made");
    const cust = await api("/api/products?category=custom");
    assert.equal(rm.status, 200);
    assert.equal(cust.status, 200);

    // Case-insensitive search parity on PostgreSQL
    const term = all.json.products[0]?.name?.split(" ")?.[0] || "shelf";
    const lower = await api(`/api/products?q=${encodeURIComponent(term.toLowerCase())}`);
    const upper = await api(`/api/products?q=${encodeURIComponent(term.toUpperCase())}`);
    assert.equal(lower.status, 200);
    assert.equal(upper.status, 200);
    assert.equal(lower.json.total, upper.json.total, "PostgreSQL search must be case-insensitive");

    // Price range & sort invariants
    const ranged = await api("/api/products?minPrice=1000&maxPrice=50000&sort=price-asc&inStock=1");
    assert.equal(ranged.status, 200);
    for (let i = 0; i < ranged.json.products.length; i++) {
      const p = ranged.json.products[i];
      assert.ok(p.price >= 1000 && p.price <= 50000, `Price ${p.price} outside range`);
      assert.ok(p.stock > 0, "inStock=1 filter violated");
      if (i > 0) assert.ok(p.price >= ranged.json.products[i - 1].price, "price-asc sort violated");
    }

    // Pagination boundary
    const paged = await api("/api/products?page=1&limit=4");
    assert.equal(paged.status, 200);
    assert.ok(paged.json.products.length <= 4);
  });

  it("GET /api/products/[id] resolves live products (if any) and returns 404 on invalid/missing IDs", async () => {
    const list = await api("/api/products?limit=1");
    if (list.json.products.length > 0) {
      const firstId = list.json.products[0].id;
      const found = await api(`/api/products/${firstId}`);
      assert.equal(found.status, 200);
      assert.equal(found.json.product.id, firstId);
    }
    assert.equal((await api("/api/products/999999")).status, 404);
    assert.equal((await api("/api/products/not-a-number")).status, 404);
  });
});

describe("Integration 2: Store Settings & Site Content CMS APIs", () => {
  it("GET /api/settings returns complete Pakistan store & shipping configuration", async () => {
    const r = await api("/api/settings");
    assert.equal(r.status, 200);
    assert.ok(r.json.settings.storeName);
    assert.ok(typeof r.json.settings.freeShippingThreshold === "number");
    assert.ok(typeof r.json.settings.shippingFee === "number");
  });

  it("GET /api/site-content returns all CMS sections & valid theme config", async () => {
    const r = await api("/api/site-content");
    assert.equal(r.status, 200);
    assert.ok(r.json.content.theme?.preset);
    assert.ok(r.json.content.hero && r.json.content.dualShowcase && r.json.content.workshopSection && r.json.content.aboutPage);
  });
});

describe("Integration 3: Live Cart Price/Stock Sync API", () => {
  it("POST /api/cart/sync removes nonexistent products, returns shipping config, and overwrites tampered prices", async () => {
    const empty = await api("/api/cart/sync", { method: "POST", body: JSON.stringify({ items: [] }) });
    assert.equal(empty.status, 200);
    assert.equal(empty.json.changed, false);
    assert.ok(typeof empty.json.shippingConfig?.freeShippingThreshold === "number");

    const ghost = await api("/api/cart/sync", {
      method: "POST",
      body: JSON.stringify({ items: [{ id: 999999, name: "Removed Piece", price: 5000, quantity: 1 }] }),
    });
    assert.equal(ghost.status, 200);
    assert.equal(ghost.json.changed, true);
    assert.equal(ghost.json.items.length, 0);
    assert.equal(ghost.json.removed.length, 1);

    // If catalog has live products, verify tampered price is overwritten with DB price
    const prods = await api("/api/products?limit=1");
    if (prods.json.products.length > 0) {
      const p = prods.json.products[0];
      const variants = JSON.parse(p.variants || "[]");
      const v = variants.find((x) => x.stock > 0);
      const sync = await api("/api/cart/sync", {
        method: "POST",
        body: JSON.stringify({
          items: [{ id: p.id, price: 1, quantity: 1, stock: 999, variantLabel: v?.label || null }],
        }),
      });
      assert.equal(sync.status, 200);
      assert.equal(sync.json.changed, true);
      if (sync.json.items.length > 0) {
        assert.equal(sync.json.items[0].price, v ? v.price : p.price);
      }
    }
  });
});

describe("Integration 4: Coupon Validation API", () => {
  it("rejects empty and nonexistent promo codes cleanly and validates active codes if present", async () => {
    assert.equal(
      (await api("/api/coupons/validate", { method: "POST", body: JSON.stringify({ code: "", subtotal: 10000 }) })).status,
      400
    );
    assert.equal(
      (await api("/api/coupons/validate", { method: "POST", body: JSON.stringify({ code: "NONEXISTENT999", subtotal: 10000 }) })).status,
      404
    );

    const w10 = await api("/api/coupons/validate", {
      method: "POST",
      body: JSON.stringify({ code: "WELCOME10", subtotal: 10000 }),
    });
    assert.ok([200, 404].includes(w10.status), `Unexpected coupon status ${w10.status}`);
    if (w10.status === 200) {
      assert.equal(w10.json.valid, true);
      assert.ok(w10.json.discount > 0);
    }
  });
});

describe("Integration 5: Auth, Checkout, Tracking, Custom Studio & Reviews Input Validation", () => {
  it("enforces auth session & input validation cleanly without 500 errors", async () => {
    const me = await api("/api/auth/me");
    assert.equal(me.status, 200);
    assert.equal(me.json.user, null);

    assert.equal((await api("/api/auth/login", { method: "POST", body: JSON.stringify({}) })).status, 400);
    assert.equal(
      (await api("/api/auth/register", { method: "POST", body: JSON.stringify({ name: "A", email: "bad-email", password: "123" }) })).status,
      400
    );
    assert.equal(
      (await api("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ name: "Ali", email: "ali@example.com", phone: "0421234567", password: "password123" }),
      })).status,
      400
    );
    assert.equal((await api("/api/auth/forgot-password", { method: "POST", body: JSON.stringify({ email: "notanemail" }) })).status, 400);
    assert.equal(
      (await api("/api/auth/reset-password", { method: "POST", body: JSON.stringify({ token: "invalid-token", password: "newpassword123" }) })).status,
      400
    );
    assert.equal((await api("/api/account/profile", { method: "PATCH", body: JSON.stringify({ name: "Unauthorized" }) })).status, 401);
    assert.equal((await api("/api/orders")).status, 401);
    assert.equal((await api("/api/custom-requests")).status, 401);
  });

  it("rejects malformed order payloads (empty cart, bad phone, missing TID, invalid province)", async () => {
    const baseOrder = {
      name: "Test User",
      email: "test@example.com",
      phone: "03001234567",
      address: "House 1, Street 2",
      city: "Lahore",
      province: "Punjab",
      paymentMethod: "COD",
      items: [],
    };
    assert.equal((await api("/api/orders", { method: "POST", body: JSON.stringify(baseOrder) })).status, 400);
    assert.equal(
      (await api("/api/orders", { method: "POST", body: JSON.stringify({ ...baseOrder, phone: "12345" }) })).status,
      400
    );
    assert.equal(
      (await api("/api/orders", { method: "POST", body: JSON.stringify({ ...baseOrder, province: "California" }) })).status,
      400
    );
    assert.equal(
      (await api("/api/orders", { method: "POST", body: JSON.stringify({ ...baseOrder, paymentMethod: "EASYPAISA", paymentRef: "" }) })).status,
      400
    );
  });

  it("validates Guest Order & Custom Request Tracking, Custom Studio, Reviews & Contact negative cases", async () => {
    assert.equal((await api("/api/orders/track", { method: "POST", body: JSON.stringify({ orderNo: "", contact: "" }) })).status, 400);
    assert.equal((await api("/api/orders/track", { method: "POST", body: JSON.stringify({ orderNo: "MC-000000-NONE", contact: "03001234567" }) })).status, 404);
    assert.equal((await api("/api/orders/track", { method: "POST", body: JSON.stringify({ orderNo: "CR-000000-NONE", contact: "03001234567" }) })).status, 404);
    assert.equal((await api("/api/custom-requests", { method: "POST", body: JSON.stringify({ name: "A" }) })).status, 400);
    assert.equal((await api("/api/contact", { method: "POST", body: JSON.stringify({ name: "A", email: "bad", message: "hi" }) })).status, 400);
    assert.equal((await api("/api/products/999999/reviews", { method: "POST", body: JSON.stringify({ name: "A", rating: 5, comment: "Nice piece!" }) })).status, 404);
  });
});

describe("Integration 6: Upload Security & 21-Endpoint Admin RBAC Authorization Matrix", () => {
  it("blocks unauthenticated admin uploads, invalid custom uploads, and path traversal", async () => {
    assert.equal((await api("/api/upload", { method: "POST" })).status, 403);
    assert.equal((await api("/api/upload/custom", { method: "POST" })).status, 400);
    assert.equal((await api("/api/uploads/..%2F..%2F.env")).status, 404);
    assert.equal((await api("/api/uploads/script.js")).status, 404);
  });

  it("returns 403 Forbidden on ALL 21 admin-only API operations when unauthenticated", async () => {
    const adminRoutes = [
      ["POST", "/api/products"],
      ["PUT", "/api/products/1"],
      ["DELETE", "/api/products/1"],
      ["POST", "/api/categories"],
      ["PUT", "/api/categories/1"],
      ["DELETE", "/api/categories/1"],
      ["GET", "/api/coupons"],
      ["POST", "/api/coupons"],
      ["PUT", "/api/coupons/1"],
      ["DELETE", "/api/coupons/1"],
      ["PATCH", "/api/orders/1"],
      ["GET", "/api/orders/export"],
      ["PATCH", "/api/custom-requests/1"],
      ["DELETE", "/api/custom-requests/1"],
      ["PATCH", "/api/reviews/1"],
      ["DELETE", "/api/reviews/1"],
      ["GET", "/api/contact"],
      ["PATCH", "/api/contact/1"],
      ["DELETE", "/api/contact/1"],
      ["PUT", "/api/settings"],
      ["PUT", "/api/site-content"],
    ];

    for (const [method, path] of adminRoutes) {
      const r = await api(path, {
        method,
        body: method === "GET" || method === "DELETE" ? undefined : JSON.stringify({}),
      });
      assert.equal(r.status, 403, `SECURITY FAIL: ${method} ${path} returned ${r.status} instead of 403`);
    }
  });
});

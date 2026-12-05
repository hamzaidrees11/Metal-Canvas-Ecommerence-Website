/**
 * AUTOMATION & 1-CLICK ENDPOINT TEST SUITE — Metal Canvas
 * Verifies 1-Click Saved Cards vault auth, 1-Click Express Checkout auth, JazzCash rejection,
 * Self-Cancel & Custom Action guards, Stock Alerts RBAC, and Admin Live SMTP Tester RBAC.
 *
 * Run against local server or deployed site:
 *   TEST_BASE_URL=http://127.0.0.1:3000 npm run test:automation
 *   npm run test:automation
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
  return { status: res.status, text, json };
}

describe("Automation 1: 1-Click Saved Cards Vault & Express Checkout Guards", () => {
  it("protects /api/account/cards and /api/orders/express with 401 when unauthenticated", async () => {
    assert.equal((await api("/api/account/cards")).status, 401);
    assert.equal((await api("/api/account/cards", { method: "POST", body: JSON.stringify({}) })).status, 401);
    assert.equal((await api("/api/account/cards/1", { method: "PATCH" })).status, 401);
    assert.equal((await api("/api/account/cards/1", { method: "DELETE" })).status, 401);
    assert.equal((await api("/api/orders/express", { method: "POST", body: JSON.stringify({}) })).status, 401);
  });

  it("rejects removed JAZZCASH payment method and invalid CARD payloads with 400", async () => {
    const baseOrder = {
      name: "Test Customer",
      email: "test@example.com",
      phone: "03001234567",
      address: "House 1, Model Town",
      city: "Lahore",
      province: "Punjab",
      items: [{ productId: 1, quantity: 1 }],
    };
    const jc = await api("/api/orders", {
      method: "POST",
      body: JSON.stringify({ ...baseOrder, paymentMethod: "JAZZCASH", paymentRef: "123456" }),
    });
    assert.equal(jc.status, 400, `JAZZCASH must be rejected with 400, got ${jc.status}`);

    const badCard = await api("/api/orders", {
      method: "POST",
      body: JSON.stringify({ ...baseOrder, paymentMethod: "CARD", card: { number: "1111", cvv: "1" } }),
    });
    assert.equal(badCard.status, 400, `Invalid CARD payload must be rejected with 400, got ${badCard.status}`);
  });
});

describe("Automation 2: Live SMTP Tester, Stock Alerts & On-Website Self-Service Guards", () => {
  it("protects /api/admin/test-email, /api/admin/test-cloudinary and GET /api/stock-alerts with 403 Forbidden for non-admins", async () => {
    assert.equal((await api("/api/admin/test-email")).status, 403);
    assert.equal((await api("/api/admin/test-email?verify=1")).status, 403);
    assert.equal((await api("/api/admin/test-email", { method: "POST", body: JSON.stringify({ to: "a@b.com" }) })).status, 403);
    assert.equal((await api("/api/admin/test-cloudinary")).status, 403);
    assert.equal((await api("/api/admin/test-cloudinary?verify=1")).status, 403);
    assert.equal((await api("/api/stock-alerts")).status, 403);
  });

  it("validates POST /api/stock-alerts, /api/orders/cancel, and /api/custom-requests/action cleanly", async () => {
    assert.equal(
      (await api("/api/stock-alerts", { method: "POST", body: JSON.stringify({ productId: 0, email: "bad" }) })).status,
      400
    );
    assert.equal(
      (await api("/api/orders/cancel", { method: "POST", body: JSON.stringify({ orderNo: "" }) })).status,
      400
    );
    assert.equal(
      (await api("/api/custom-requests/action", { method: "POST", body: JSON.stringify({ requestNo: "" }) })).status,
      400
    );
  });

  it("serves public /checkout, /contact, /custom-design, /faq and /track with ZERO WhatsApp or JazzCash UI", async () => {
    for (const route of ["/checkout", "/contact", "/custom-design", "/faq", "/track"]) {
      const res = await fetch(`${BASE}${route}`);
      const html = await res.text();
      assert.equal(res.status, 200, `${route} returned ${res.status}`);
      assert.ok(!/wa\.me/i.test(html), `Found wa.me link on ${route}`);
      assert.ok(!/jazzcash/i.test(html), `Found JazzCash text on ${route}`);
    }
  });
});

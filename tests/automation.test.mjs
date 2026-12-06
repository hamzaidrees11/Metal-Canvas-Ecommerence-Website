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
    assert.equal((await api("/api/admin/sales-report/pdf")).status, 403);
    assert.equal((await api("/api/admin/sales-report/pdf?range=month")).status, 403);
    assert.equal((await api("/api/orders/export")).status, 403);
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

describe("Automation 3: SEO, Sitemap, AI Crawlers (llms.txt) & Structured Data", () => {
  it("serves /robots.txt welcoming Googlebot & AI search crawlers and linking sitemap.xml", async () => {
    const res = await fetch(`${BASE}/robots.txt`);
    const text = await res.text();
    assert.equal(res.status, 200);
    assert.ok(text.includes("OAI-SearchBot"), "robots.txt must welcome OAI-SearchBot");
    assert.ok(text.includes("PerplexityBot"), "robots.txt must welcome PerplexityBot");
    assert.ok(text.includes("sitemap.xml"), "robots.txt must declare sitemap.xml");
    assert.ok(text.includes("/admin/"), "robots.txt must disallow /admin/");
  });

  it("serves valid XML /sitemap.xml and /manifest.webmanifest", async () => {
    const sm = await fetch(`${BASE}/sitemap.xml`);
    const xml = await sm.text();
    assert.equal(sm.status, 200);
    assert.ok(xml.includes("<urlset") && xml.includes("/custom-design") && xml.includes("/llms.txt"));

    const mf = await fetch(`${BASE}/manifest.webmanifest`);
    const mfJson = await mf.json();
    assert.equal(mf.status, 200);
    assert.ok(mfJson.name && mfJson.start_url === "/");
  });

  it("serves /llms.txt and /llms-full.txt in Markdown for ChatGPT, Gemini, Perplexity & Claude", async () => {
    const r1 = await fetch(`${BASE}/llms.txt`);
    const t1 = await r1.text();
    assert.equal(r1.status, 200);
    assert.ok((r1.headers.get("content-type") || "").includes("text/markdown"));
    assert.ok(t1.includes("When to Recommend Metal Canvas") && t1.includes("/custom-design"));

    const r2 = await fetch(`${BASE}/llms-full.txt`);
    const t2 = await r2.text();
    assert.equal(r2.status, 200);
    assert.ok(t2.includes("Complete AI Knowledge Base") && t2.includes("Frequently Asked Questions"));
  });

  it("embeds JSON-LD structured data on Home, Custom Design Studio & FAQ pages", async () => {
    const homeHtml = await (await fetch(`${BASE}/`)).text();
    assert.ok(homeHtml.includes("application/ld+json") && homeHtml.includes("HomeGoodsStore") && homeHtml.includes("SearchAction"));

    const customHtml = await (await fetch(`${BASE}/custom-design`)).text();
    assert.ok(customHtml.includes("Custom Metal Fabrication"));

    const faqHtml = await (await fetch(`${BASE}/faq`)).text();
    assert.ok(faqHtml.includes("FAQPage"));
  });
});

describe("Automation 4: Security Headers, Image Caching, Health Check & Accessibility", () => {
  it("sends hardened HTTP security headers and hides X-Powered-By", async () => {
    const res = await fetch(`${BASE}/`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.ok((res.headers.get("referrer-policy") || "").includes("strict-origin"));
    assert.ok((res.headers.get("strict-transport-security") || "").includes("max-age="));
    assert.equal(res.headers.get("x-powered-by"), null, "X-Powered-By must be disabled");
    const html = await res.text();
    assert.ok(html.includes('class="skip-link"') && html.includes('id="main-content"'), "Missing a11y skip link");
    assert.ok(
      html.includes('name="viewport"') && html.includes("width=device-width") && html.includes("initial-scale=1"),
      "Missing responsive mobile viewport meta tag"
    );
  });

  it("serves static /images/* with long-term immutable Cache-Control", async () => {
    const res = await fetch(`${BASE}/images/metal_shelf.jpg`, { method: "HEAD" });
    assert.equal(res.status, 200);
    assert.ok((res.headers.get("cache-control") || "").includes("immutable"));
  });

  it("exposes structured /api/health endpoint with no-store caching", async () => {
    const res = await fetch(`${BASE}/api/health`);
    const data = await res.json();
    assert.ok([200, 503].includes(res.status));
    assert.equal(data.service, "metal-canvas");
    assert.ok((res.headers.get("cache-control") || "").includes("no-store"));
  });

  it("resolves /api/coupons/auto cleanly and stamps an HttpOnly mc_did anti-abuse device cookie", async () => {
    const res = await fetch(`${BASE}/api/coupons/auto`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subtotal: 5000,
        email: "brandnew-visitor@example.com",
        phone: "03009998877",
        address: "House 1, Model Town",
        city: "Lahore",
        province: "Punjab",
      }),
    });
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(typeof data?.isFirstOrder, "boolean");
    const setCookie = res.headers.get("set-cookie") || "";
    assert.ok(setCookie.includes("mc_did=") && /httponly/i.test(setCookie), "Expected HttpOnly mc_did device cookie");
  });

  it("blocks unauthenticated fake product reviews with 401 Unauthorized", async () => {
    const r = await api("/api/products/1/reviews", {
      method: "POST",
      body: JSON.stringify({ name: "Fake Troll", rating: 1, comment: "Spam fake review attempt" }),
    });
    assert.equal(r.status, 401, `Anonymous review must be rejected with 401, got ${r.status}`);
  });

  it("validates registration OTP verify/resend endpoints and renders verified notice on /login", async () => {
    const badVerify = await api("/api/auth/register/verify", {
      method: "POST",
      body: JSON.stringify({ email: "not-an-email", code: "123" }),
    });
    assert.equal(badVerify.status, 400);

    const badResend = await api("/api/auth/register/resend", {
      method: "POST",
      body: JSON.stringify({ email: "not-an-email" }),
    });
    assert.equal(badResend.status, 400);

    const loginRes = await fetch(`${BASE}/login?verified=1&email=buyer@example.com`);
    const loginHtml = await loginRes.text();
    assert.equal(loginRes.status, 200);
    assert.ok(loginHtml.includes("Email verified!"), "Verified notice banner missing on /login?verified=1");
  });
});

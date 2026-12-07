import "server-only";
import crypto from "node:crypto";
import { isValidExpiry, validateCardInput } from "./card-utils";
import { getCanonicalBase } from "./seo";

export function isSafepayConfigured(env = process.env) {
  return Boolean(env.SAFEPAY_API_KEY?.trim() && env.SAFEPAY_SECRET_KEY?.trim());
}

export function isStripeConfigured(env = process.env) {
  return Boolean(env.STRIPE_SECRET_KEY?.trim());
}

export function isTestCardSimulationAllowed(env = process.env) {
  return env.ALLOW_TEST_CARD_SIMULATION === "true";
}

export function getSafepayConfig(env = process.env) {
  const apiKey = env.SAFEPAY_API_KEY?.trim() || "";
  const secretKey = env.SAFEPAY_SECRET_KEY?.trim() || "";
  const webhookSecret = env.SAFEPAY_WEBHOOK_SECRET?.trim() || secretKey;
  const environment =
    String(env.SAFEPAY_ENV || "").trim().toLowerCase() === "sandbox" ? "sandbox" : "production";
  const apiBase =
    environment === "sandbox" ? "https://sandbox.api.getsafepay.com" : "https://api.getsafepay.com";
  const checkoutBase =
    environment === "sandbox" ? "https://sandbox.api.getsafepay.com/components" : "https://getsafepay.com/components";

  return {
    configured: Boolean(apiKey && secretKey),
    apiKey,
    secretKey,
    webhookSecret,
    environment,
    apiBase,
    checkoutBase,
  };
}

export function getPaymentGatewayStatus(env = process.env) {
  const safepay = getSafepayConfig(env);
  const stripeLive = isStripeConfigured(env);

  if (safepay.configured) {
    return {
      live: true,
      provider: "safepay",
      safepayLive: true,
      stripeLive: false,
      mode: "safepay",
      environment: safepay.environment,
      label:
        safepay.environment === "sandbox"
          ? "Safepay Pakistan (Sandbox Test Mode — Visa / Mastercard / PayPak)"
          : "Safepay Pakistan Live Gateway (Visa / Mastercard / PayPak → Store Bank IBAN)",
    };
  }

  if (stripeLive) {
    const isTestKey = String(env.STRIPE_SECRET_KEY || "").trim().startsWith("sk_test_");
    return {
      live: true,
      provider: "stripe",
      safepayLive: false,
      stripeLive: true,
      mode: "stripe",
      environment: isTestKey ? "sandbox" : "production",
      label: isTestKey
        ? "Stripe Card Gateway (Test Key Mode)"
        : "Stripe Live Card Gateway (Real Card Charges → Merchant Bank)",
    };
  }

  return {
    live: false,
    provider: "none",
    safepayLive: false,
    stripeLive: false,
    mode: "unconfigured",
    environment: "unconfigured",
    label:
      "Not Connected Yet — Add Safepay Pakistan (SAFEPAY_API_KEY + SAFEPAY_SECRET_KEY) or Stripe (STRIPE_SECRET_KEY) to deduct real card payments into your bank account",
  };
}

/** Constant-time HMAC-SHA256 verification for Safepay tracker redirect signatures (`sig`). */
export function verifySafepayTrackerSignature(tracker, signature, secretKey) {
  const t = String(tracker || "").trim();
  const s = String(signature || "").trim();
  const key = String(secretKey || "").trim();
  if (!t || !s || !key) return false;
  const expected = crypto.createHmac("sha256", key).update(t, "utf8").digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(s.toLowerCase(), "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Constant-time HMAC-SHA256 verification for Safepay raw webhook payloads (`X-SFPY-SIGNATURE`). */
export function verifySafepayWebhookSignature(rawBody, signature, webhookSecret) {
  const body = typeof rawBody === "string" ? rawBody : String(rawBody || "");
  const s = String(signature || "").trim();
  const key = String(webhookSecret || "").trim();
  if (!body || !s || !key) return false;
  const expected = crypto.createHmac("sha256", key).update(body, "utf8").digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(s.toLowerCase(), "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Initializes a real Safepay Pakistan hosted 3D-Secure card checkout session in PKR.
 * Real money is deducted from the customer's card via 3DS OTP and settled directly
 * into the merchant's Pakistani bank account (IBAN) registered with Safepay.
 */
export async function createSafepayCheckoutSession({
  amountPkr,
  orderNo,
  accessToken = "",
  entityType = "order", // "order" | "custom_advance" | "custom_balance"
  env = process.env,
}) {
  const cfg = getSafepayConfig(env);
  if (!cfg.configured) {
    return { ok: false, error: "Safepay gateway keys are not configured." };
  }
  const amount = Math.round(Number(amountPkr || 0));
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: "Invalid payment amount." };
  }

  try {
    const res = await fetch(`${cfg.apiBase}/order/v1/init`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-SFPY-MERCHANT-SECRET": cfg.secretKey,
      },
      body: JSON.stringify({
        client: cfg.apiKey,
        amount,
        currency: "PKR",
        environment: cfg.environment,
      }),
    });
    const payload = await res.json().catch(() => ({}));
    const tracker = payload?.data?.token || payload?.token || "";
    if (!res.ok || !tracker) {
      return {
        ok: false,
        error: payload?.status?.message || payload?.message || "Could not initialize Safepay card payment session.",
      };
    }

    const base = getCanonicalBase(env);
    const redirectUrl = `${base}/api/payments/safepay/callback?orderNo=${encodeURIComponent(orderNo)}&type=${encodeURIComponent(entityType)}&token=${encodeURIComponent(accessToken)}`;
    const cancelUrl =
      entityType === "order"
        ? `${base}/order/${encodeURIComponent(orderNo)}?token=${encodeURIComponent(accessToken)}&cancelled=1`
        : `${base}/track?q=${encodeURIComponent(orderNo)}&cancelled=1`;

    const params = new URLSearchParams({
      env: cfg.environment,
      beacon: tracker,
      source: "custom",
      order_id: orderNo,
      redirect_url: redirectUrl,
      cancel_url: cancelUrl,
      webhooks: "true",
    });

    return {
      ok: true,
      provider: "safepay",
      tracker,
      redirectUrl: `${cfg.checkoutBase}?${params.toString()}`,
    };
  } catch (err) {
    return { ok: false, error: err?.message || "Could not connect to Safepay payment gateway." };
  }
}

/**
 * Creates a real Stripe Checkout Session in PKR for 3D-Secure card payments.
 */
export async function createStripeCheckoutSession({
  amountPkr,
  orderNo,
  accessToken = "",
  customerEmail = "",
  description = "Metal Canvas Order",
  entityType = "order",
  env = process.env,
}) {
  const stripeKey = env.STRIPE_SECRET_KEY?.trim();
  if (!stripeKey) {
    return { ok: false, error: "Stripe secret key is not configured." };
  }
  const amount = Math.round(Number(amountPkr || 0));
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: "Invalid payment amount." };
  }

  const base = getCanonicalBase(env);
  const successUrl = `${base}/api/payments/stripe/verify?session_id={CHECKOUT_SESSION_ID}&orderNo=${encodeURIComponent(orderNo)}&type=${encodeURIComponent(entityType)}&token=${encodeURIComponent(accessToken)}`;
  const cancelUrl =
    entityType === "order"
      ? `${base}/order/${encodeURIComponent(orderNo)}?token=${encodeURIComponent(accessToken)}&cancelled=1`
      : `${base}/track?q=${encodeURIComponent(orderNo)}&cancelled=1`;

  try {
    const form = new URLSearchParams({
      mode: "payment",
      "payment_method_types[0]": "card",
      success_url: successUrl,
      cancel_url: cancelUrl,
      client_reference_id: orderNo,
      "line_items[0][quantity]": "1",
      "line_items[0][price_data][currency]": "pkr",
      "line_items[0][price_data][unit_amount]": String(amount * 100),
      "line_items[0][price_data][product_data][name]": String(description).slice(0, 120),
      "metadata[orderNo]": orderNo,
      "metadata[entityType]": entityType,
    });
    if (customerEmail) form.set("customer_email", customerEmail);

    const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.url || !data?.id) {
      return { ok: false, error: data?.error?.message || "Could not create Stripe card checkout session." };
    }

    return {
      ok: true,
      provider: "stripe",
      sessionId: data.id,
      redirectUrl: data.url,
    };
  } catch (err) {
    return { ok: false, error: err?.message || "Could not connect to Stripe payment gateway." };
  }
}

/** Verifies a Stripe Checkout Session directly with Stripe API (`payment_status === "paid"`). */
export async function verifyStripeCheckoutSession(sessionId, env = process.env) {
  const stripeKey = env.STRIPE_SECRET_KEY?.trim();
  const id = String(sessionId || "").trim();
  if (!stripeKey || !id || !/^cs_[A-Za-z0-9_]+$/.test(id)) {
    return { ok: false, error: "Invalid Stripe session." };
  }
  try {
    const res = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${stripeKey}` },
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) {
      return { ok: false, error: data?.error?.message || "Stripe session lookup failed." };
    }
    if (data.payment_status !== "paid") {
      return { ok: false, error: "Payment has not been completed yet on Stripe." };
    }
    return {
      ok: true,
      sessionId: data.id,
      paymentIntentId: typeof data.payment_intent === "string" ? data.payment_intent : data.id,
      amountPkr: Math.round(Number(data.amount_total || 0) / 100),
      orderNo: data.client_reference_id || data.metadata?.orderNo || "",
    };
  } catch (err) {
    return { ok: false, error: err?.message || "Could not verify Stripe session." };
  }
}

/**
 * Authorizes a real card payment in PKR.
 * SECURITY GUARANTEE: NEVER fakes `PAID` when no live payment gateway (Safepay / Stripe) is connected,
 * unless `ALLOW_TEST_CARD_SIMULATION=true` is explicitly enabled for local sandbox testing.
 */
export async function authorizeCardPayment({
  amountPkr,
  description,
  savedCard,
  newCard,
  customerEmail,
  orderNo = "",
  accessToken = "",
  entityType = "order",
  env = process.env,
}) {
  const amount = Math.round(Number(amountPkr || 0));
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: "Invalid payment amount." };
  }

  const gateway = getPaymentGatewayStatus(env);
  const rejectTestCards = gateway.live && gateway.environment === "production";

  let cardBrand = "Card";
  let cardLast4 = "0000";

  if (savedCard) {
    if (!isValidExpiry(savedCard.expMonth, savedCard.expYear)) {
      return {
        ok: false,
        error: `Your saved ${savedCard.brand} •••• ${savedCard.last4} card has expired. Please use a valid card.`,
      };
    }
    cardBrand = savedCard.brand;
    cardLast4 = savedCard.last4;
  } else if (newCard) {
    const check = validateCardInput(newCard, new Date(), { rejectTestCards });
    if (check.error) return { ok: false, error: check.error };
    cardBrand = check.card.brand;
    cardLast4 = check.card.last4;
  } else if (!gateway.live) {
    return { ok: false, error: "Please select a saved card or enter valid card details." };
  }

  // 1. Live Safepay Pakistan Hosted 3D-Secure Card Checkout (Visa / Mastercard / PayPak -> Pakistani IBAN)
  if (gateway.provider === "safepay") {
    const session = await createSafepayCheckoutSession({
      amountPkr: amount,
      orderNo,
      accessToken,
      entityType,
      env,
    });
    if (!session.ok) return { ok: false, error: session.error };
    return {
      ok: true,
      requiresRedirect: true,
      redirectUrl: session.redirectUrl,
      paymentRef: session.tracker,
      cardBrand,
      cardLast4,
      mode: "safepay",
    };
  }

  // 2. Live Stripe Gateway (off-session tokenized charge for saved Stripe PMs, or hosted 3DS Checkout)
  if (gateway.provider === "stripe") {
    const stripeKey = env.STRIPE_SECRET_KEY.trim();
    if (savedCard?.stripePaymentMethodId) {
      try {
        const form = new URLSearchParams({
          amount: String(amount * 100), // PKR paisa
          currency: "pkr",
          payment_method: savedCard.stripePaymentMethodId,
          confirm: "true",
          off_session: "true",
          description: String(description || "Metal Canvas Order").slice(0, 200),
        });
        if (customerEmail) form.set("receipt_email", customerEmail);
        const res = await fetch("https://api.stripe.com/v1/payment_intents", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${stripeKey}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: form.toString(),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.error || data.status !== "succeeded") {
          return {
            ok: false,
            error: data?.error?.message || "Card charge was declined or requires 3D Secure verification.",
          };
        }
        return {
          ok: true,
          requiresRedirect: false,
          paymentRef: data.id,
          cardBrand,
          cardLast4,
          mode: "stripe",
        };
      } catch (err) {
        return { ok: false, error: err?.message || "Could not reach Stripe payment gateway." };
      }
    }

    // Hosted Stripe Checkout for new cards (handles 3D Secure OTP & real money deduction PCI-safely)
    const session = await createStripeCheckoutSession({
      amountPkr: amount,
      orderNo,
      accessToken,
      customerEmail,
      description,
      entityType,
      env,
    });
    if (!session.ok) return { ok: false, error: session.error };
    return {
      ok: true,
      requiresRedirect: true,
      redirectUrl: session.redirectUrl,
      paymentRef: session.sessionId,
      cardBrand,
      cardLast4,
      mode: "stripe_checkout",
    };
  }

  // 3. Explicit test-only simulation opt-in (NEVER active in production by default)
  if (isTestCardSimulationAllowed(env)) {
    const ref = `CARD-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    return {
      ok: true,
      requiresRedirect: false,
      paymentRef: ref,
      cardBrand,
      cardLast4,
      mode: "test_simulation",
    };
  }

  // 4. Anti-fraud hard stop: NEVER mark a card order PAID when no real gateway is connected!
  return {
    ok: false,
    code: "GATEWAY_NOT_CONFIGURED",
    error:
      "Online Card payments cannot deduct funds yet because the store's live Card Gateway (Safepay Pakistan or Stripe) is not connected. Please pay via Bank Transfer or Cash on Delivery.",
  };
}

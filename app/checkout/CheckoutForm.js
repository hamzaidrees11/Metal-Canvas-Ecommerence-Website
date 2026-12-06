"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "@/components/CartProvider";
import {
  PROVINCES,
  buildPaymentMethods,
  evaluateCartCodEligibility,
  formatCouponLabel,
  formatPKR,
  isValidPakPhone,
  optimizeImageUrl,
  pickBestAutoCoupon,
  shippingFor,
} from "@/lib/store";
import { detectCardBrand, formatCardLabel, formatCardNumber } from "@/lib/card-utils";
import { getCitiesForProvince, validateCityInProvince } from "@/lib/pakistan-locations";
import { fetchJson, makeIdempotencyKey } from "@/lib/fetch-safe";

export default function CheckoutForm({
  user,
  savedCards = [],
  settings,
  initialIsFirstOrder = true,
  autoCoupons = [],
}) {
  const { items, ready, subtotal, clear, syncWithServer, productOptions, updateOption } = useCart();
  const router = useRouter();
  const paymentMethods = buildPaymentMethods(settings);

  const defaultCard = savedCards.find((c) => c.isDefault) || savedCards[0] || null;
  const hasCompleteAddress = Boolean(user?.address && user?.city && user?.province && isValidPakPhone(user?.phone));
  const expressReady = Boolean(user && hasCompleteAddress && defaultCard);

  const [form, setForm] = useState({
    name: user?.name || "",
    email: user?.email || "",
    phone: user?.phone || "",
    province: user?.province || "",
    city: user?.city || "",
    address: user?.address || "",
    notes: "",
  });

  const [method, setMethod] = useState("CARD");
  const [selectedCardId, setSelectedCardId] = useState(defaultCard ? String(defaultCard.id) : "new");
  const [newCard, setNewCard] = useState({
    holderName: user?.name || "",
    number: "",
    expMonth: "",
    expYear: "",
    cvv: "",
  });
  const [saveCard, setSaveCard] = useState(Boolean(user));
  const [paymentRef, setPaymentRef] = useState("");
  const [copiedMethod, setCopiedMethod] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [manualCoupon, setManualCoupon] = useState(null);
  const [couponMode, setCouponMode] = useState("auto"); // "auto" | "manual" | "dismissed"
  const [isFirstOrder, setIsFirstOrder] = useState(Boolean(initialIsFirstOrder));
  const [returningNotice, setReturningNotice] = useState("");
  const [couponError, setCouponError] = useState("");
  const [couponBusy, setCouponBusy] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [expressBusy, setExpressBusy] = useState(false);
  const [showFullForm, setShowFullForm] = useState(!expressReady);
  // Stable per-attempt idempotency key: guarantees double-clicks or 3G retries never double-order/double-charge
  const idemKeyRef = useRef("");
  const cartFingerprint = items.map((i) => `${i.key}:${i.quantity}`).join(",");

  const { best: autoOffer, nextUnlock } = pickBestAutoCoupon(autoCoupons, {
    subtotal,
    isFirstOrder,
    shippingFee: settings.shippingFee,
    freeShippingThreshold: settings.freeShippingThreshold,
  });

  const appliedCoupon =
    couponMode === "manual"
      ? manualCoupon
      : couponMode === "auto"
      ? autoOffer
      : null;
  const isAutoApplied = couponMode === "auto" && Boolean(autoOffer);

  const { codAllowed, advanceOnlyItems } = evaluateCartCodEligibility(items);
  const availablePaymentMethods = codAllowed ? paymentMethods : paymentMethods.filter((m) => m.id !== "COD");
  const effectiveMethod = !codAllowed && method === "COD" ? "CARD" : method;

  useEffect(() => {
    idemKeyRef.current = makeIdempotencyKey("order");
  }, [cartFingerprint, effectiveMethod, appliedCoupon?.code]);

  useEffect(() => {
    if (ready) syncWithServer();
  }, [ready, syncWithServer]);

  // Verify multi-signal first-order eligibility live on the server as email, phone, or delivery address are entered
  useEffect(() => {
    if (autoCoupons.length === 0 || subtotal <= 0) return;
    const cleanEmail = form.email.trim();
    const hasEmail = /^\S+@\S+\.\S+$/.test(cleanEmail);
    const hasPhone = isValidPakPhone(form.phone);
    const hasAddr = form.address.trim().length >= 4 && form.city.trim().length >= 2;
    if (!hasEmail && !hasPhone && !hasAddr) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      const { ok, data } = await fetchJson("/api/coupons/auto", {
        method: "POST",
        body: JSON.stringify({
          subtotal,
          email: hasEmail ? cleanEmail : "",
          phone: hasPhone ? form.phone : "",
          address: hasAddr ? form.address : "",
          city: hasAddr ? form.city : "",
          province: form.province || "",
        }),
      });
      if (cancelled || !ok || !data) return;
      const eligible = Boolean(data.isFirstOrder);
      setIsFirstOrder(eligible);
      if (!eligible) {
        setReturningNotice("Welcome back! First-order welcome coupons are limited to one order per customer, phone, device, or address.");
      } else {
        setReturningNotice("");
      }
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [autoCoupons.length, subtotal, form.email, form.phone, form.address, form.city, form.province]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const provinceCities = form.province ? getCitiesForProvince(form.province) : [];
  const cityCheck =
    form.province && form.city.trim().length >= 2 ? validateCityInProvince(form.city, form.province) : null;
  const selected = availablePaymentMethods.find((m) => m.id === effectiveMethod);
  const cardBrand = detectCardBrand(newCard.number);

  const discount = appliedCoupon ? appliedCoupon.discount || 0 : 0;
  const discountedSubtotal = Math.max(0, subtotal - discount);
  const couponFreeShipping = Boolean(appliedCoupon?.freeShipping);
  const shipping = couponFreeShipping
    ? 0
    : shippingFor(discountedSubtotal, settings.freeShippingThreshold, settings.shippingFee);
  const total = discountedSubtotal + shipping;
  const freeShipRemaining =
    !couponFreeShipping && settings.freeShippingThreshold > 0 && discountedSubtotal < settings.freeShippingThreshold
      ? settings.freeShippingThreshold - discountedSubtotal
      : 0;

  async function applyCoupon() {
    if (!couponInput.trim()) return;
    setCouponError("");
    setCouponBusy(true);
    const { ok, data, error: reqErr } = await fetchJson("/api/coupons/validate", {
      method: "POST",
      body: JSON.stringify({
        code: couponInput.trim(),
        subtotal,
        email: form.email,
        phone: form.phone,
        address: form.address,
        city: form.city,
        province: form.province,
      }),
    });
    setCouponBusy(false);
    if (!ok) {
      setCouponError(reqErr || "Invalid promo code.");
    } else {
      setManualCoupon({
        code: data.coupon.code,
        type: data.coupon.type,
        value: data.coupon.value,
        firstOrderOnly: Boolean(data.coupon.firstOrderOnly),
        discount: data.discount || 0,
        freeShipping: Boolean(data.freeShipping),
        shippingSaved: data.shippingSaved || 0,
      });
      setCouponMode("manual");
      setCouponInput(data.coupon.code);
    }
  }

  async function copyPaymentDetails(methodId, text) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopiedMethod(methodId);
        setTimeout(() => setCopiedMethod((cur) => (cur === methodId ? "" : cur)), 2000);
      }
    } catch {}
  }

  async function runOneClickExpress() {
    if (!defaultCard || expressBusy || loading) return;
    setError("");
    setExpressBusy(true);
    if (!idemKeyRef.current) idemKeyRef.current = makeIdempotencyKey("express");
    const { ok, data, error: reqErr } = await fetchJson("/api/orders/express", {
      method: "POST",
      headers: { "Idempotency-Key": idemKeyRef.current },
      body: JSON.stringify({
        paymentMethod: "CARD",
        savedCardId: defaultCard.id,
        couponCode: appliedCoupon?.code || "",
        items: items.map((i) => ({
          productId: i.id,
          quantity: i.quantity,
          variantLabel: i.variantLabel || null,
          selectedImage: i.image || null,
          customText: i.customText || null,
          customImage: i.customImage || null,
        })),
      }),
    });
    if (!ok) {
      setExpressBusy(false);
      setShowFullForm(true);
      return setError(reqErr || "Express checkout could not complete.");
    }
    clear();
    const qs = data.accessToken ? `?token=${encodeURIComponent(data.accessToken)}` : "";
    router.push(`/order/${data.orderNo}${qs}`);
  }

  async function submit(e) {
    e.preventDefault();
    if (loading || expressBusy) return;
    setError("");
    if (form.name.trim().length < 2) return setError("Please enter your full name.");
    if (!isValidPakPhone(form.phone)) return setError("Enter a valid Pakistani mobile number, e.g. 03001234567.");
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) return setError("Please enter a valid email address.");
    if (!PROVINCES.includes(form.province)) return setError("Please select your province first.");
    const locCheck = validateCityInProvince(form.city, form.province);
    if (!locCheck.ok) return setError(locCheck.error);
    if (form.address.trim().length < 5) return setError("Please enter your complete delivery address (house #, street, block/area).");
    if (form.notes.trim().length < 2) return setError("Please enter a nearby landmark or delivery instructions in Order notes.");
    if (selected?.needsRef && paymentRef.trim().length < 4) {
      return setError(`Please enter your ${selected.label} transaction ID.`);
    }

    const usingSavedCard = effectiveMethod === "CARD" && selectedCardId !== "new";
    if (effectiveMethod === "CARD" && !usingSavedCard) {
      if (!newCard.holderName.trim() || newCard.number.replace(/\D/g, "").length < 13 || !newCard.expMonth || !newCard.expYear || newCard.cvv.length < 3) {
        return setError("Please enter complete Visa, Mastercard, or PayPak card details.");
      }
    }

    setLoading(true);
    if (!idemKeyRef.current) idemKeyRef.current = makeIdempotencyKey("order");
    const { ok, data, error: reqErr } = await fetchJson("/api/orders", {
      method: "POST",
      headers: { "Idempotency-Key": idemKeyRef.current },
      body: JSON.stringify({
        ...form,
        paymentMethod: effectiveMethod,
        paymentRef,
        savedCardId: usingSavedCard ? Number(selectedCardId) : null,
        card: effectiveMethod === "CARD" && !usingSavedCard ? newCard : null,
        saveCard: Boolean(user && effectiveMethod === "CARD" && !usingSavedCard && saveCard),
        couponCode: appliedCoupon?.code || "",
        items: items.map((i) => ({
          productId: i.id,
          quantity: i.quantity,
          variantLabel: i.variantLabel || null,
          selectedImage: i.image || null,
          customText: i.customText || null,
          customImage: i.customImage || null,
        })),
      }),
    });
    if (!ok) {
      setLoading(false);
      return setError(reqErr || "Something went wrong. Please try again.");
    }
    clear();
    const qs = data.accessToken ? `?token=${encodeURIComponent(data.accessToken)}` : "";
    router.push(`/order/${data.orderNo}${qs}`);
  }

  if (!ready) return <div style={{ minHeight: "50vh" }} />;

  if (items.length === 0) {
    return (
      <div className="empty">
        <h3>Your cart is empty</h3>
        <p className="muted">Add a piece or two before checking out.</p>
        <Link href="/shop" className="btn">
          Browse the shop
        </Link>
      </div>
    );
  }

  return (
    <div className="cart-layout">
      <div className="checkout-steps">
        {expressReady && (
          <section className="panel express-banner" id="express-1click-banner">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem", flexWrap: "wrap" }}>
              <div>
                <span className="eyebrow" style={{ color: "var(--brass-light)" }}>⚡ Instant 1-Click Checkout</span>
                <h2 style={{ margin: "0.25rem 0 0.4rem", fontSize: "1.45rem", color: "#fff" }}>
                  Pay in 1 click — no forms needed
                </h2>
                <p style={{ margin: 0, fontSize: "0.9rem", opacity: 0.88 }}>
                  <strong>Deliver to:</strong> {user.address}, {user.city}, {user.province} · {user.phone}
                  <br />
                  <strong>Pay with:</strong> {formatCardLabel(defaultCard)} (Instant Auto-Confirmation)
                </p>
              </div>
              <button
                type="button"
                className="btn btn-brass"
                onClick={runOneClickExpress}
                disabled={expressBusy}
                id="checkout-1click-btn"
              >
                {expressBusy ? "Authorizing…" : `⚡ 1-Click Pay ${formatPKR(total)}`}
              </button>
            </div>
            <div style={{ marginTop: "0.85rem", display: "flex", gap: "1rem", flexWrap: "wrap", fontSize: "0.84rem" }}>
              <button
                type="button"
                className="text-btn"
                style={{ color: "var(--brass-light)" }}
                onClick={() => setShowFullForm((v) => !v)}
              >
                {showFullForm ? "Hide full checkout form ↑" : "Change address, card, or payment method ↓"}
              </button>
              <Link href="/account#saved-cards" style={{ color: "var(--on-steel-muted)", textDecoration: "underline" }}>
                Manage saved cards
              </Link>
            </div>
          </section>
        )}

        {!user && (
          <div className="demo-box">
            Want <strong>1-Click Checkout</strong> on every order?{" "}
            <Link href="/login?next=/checkout" className="link">
              Log in or Sign up
            </Link>{" "}
            to save your card &amp; delivery address — or check out below as a guest.
          </div>
        )}

        {showFullForm && (
          <form id="checkout-full-form" onSubmit={submit} style={{ display: "grid", gap: "1.25rem" }}>
            <section className="panel">
              <h2 style={{ fontSize: "1.4rem" }}>1. Delivery details</h2>
              <p className="muted" style={{ fontSize: "0.84rem", margin: "-0.35rem 0 0.85rem" }}>
                All fields marked with * are required so our courier can deliver without delay.
              </p>
              <div className="form-grid">
                <div className="field full">
                  <label htmlFor="co-name">Full name *</label>
                  <input id="co-name" className="input" required minLength={2} value={form.name} onChange={set("name")} autoComplete="name" />
                </div>
                <div className="field">
                  <label htmlFor="co-phone">Mobile number *</label>
                  <input
                    id="co-phone"
                    className="input"
                    required
                    inputMode="tel"
                    placeholder="03XX XXXXXXX"
                    value={form.phone}
                    onChange={set("phone")}
                    autoComplete="tel"
                  />
                </div>
                <div className="field">
                  <label htmlFor="co-email">Email (for order receipt &amp; tracking) *</label>
                  <input id="co-email" className="input" type="email" required value={form.email} onChange={set("email")} autoComplete="email" />
                </div>
                <div className="field">
                  <label htmlFor="co-province">Province *</label>
                  <select
                    id="co-province"
                    className="select"
                    required
                    value={form.province}
                    onChange={(e) => {
                      const nextProv = e.target.value;
                      setForm((f) => ({
                        ...f,
                        province: nextProv,
                        // Reset city if user switches province and old city doesn't belong to it
                        city: f.city && !validateCityInProvince(f.city, nextProv).ok ? "" : f.city,
                      }));
                      if (error) setError("");
                    }}
                  >
                    <option value="">Select province first…</option>
                    {PROVINCES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="co-city">City *</label>
                  <input
                    id="co-city"
                    className="input"
                    required
                    minLength={2}
                    disabled={!form.province}
                    placeholder={form.province ? `Select or type city in ${form.province}` : "Select province first"}
                    value={form.city}
                    onChange={(e) => {
                      setForm((f) => ({ ...f, city: e.target.value }));
                      if (error) setError("");
                    }}
                    list="pk-province-cities"
                    autoComplete="address-level2"
                  />
                  <datalist id="pk-province-cities">
                    {provinceCities.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                  {cityCheck?.ok && (
                    <span className="hint" style={{ color: "var(--success)", marginTop: "0.2rem" }}>
                      ✓ Verified in {form.province}
                    </span>
                  )}
                  {cityCheck && !cityCheck.ok && (
                    <div className="hint" role="alert" style={{ color: "var(--danger)", marginTop: "0.25rem", display: "grid", gap: "0.25rem" }}>
                      <span>{cityCheck.error}</span>
                      {cityCheck.mismatch && cityCheck.expectedProvince && (
                        <button
                          type="button"
                          className="text-btn"
                          style={{ justifySelf: "start", fontSize: "0.8rem" }}
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              province: cityCheck.expectedProvince,
                              city: cityCheck.suggestedCity || f.city,
                            }))
                          }
                        >
                          Switch province to {cityCheck.expectedProvince} →
                        </button>
                      )}
                      {!cityCheck.mismatch && cityCheck.suggestedCity && (
                        <button
                          type="button"
                          className="text-btn"
                          style={{ justifySelf: "start", fontSize: "0.8rem" }}
                          onClick={() => setForm((f) => ({ ...f, city: cityCheck.suggestedCity }))}
                        >
                          Use “{cityCheck.suggestedCity}” →
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <div className="field full">
                  <label htmlFor="co-address">Complete street address *</label>
                  <input
                    id="co-address"
                    className="input"
                    required
                    minLength={5}
                    placeholder="House #, street, block / sector, mohalla / area"
                    value={form.address}
                    onChange={set("address")}
                    autoComplete="street-address"
                  />
                </div>
                <div className="field full">
                  <label htmlFor="co-notes">Nearby landmark &amp; delivery notes *</label>
                  <textarea
                    id="co-notes"
                    className="textarea"
                    required
                    minLength={2}
                    placeholder="Nearby landmark, call timing, delivery instructions, or preferred photo #"
                    value={form.notes}
                    onChange={set("notes")}
                  />
                </div>
              </div>
            </section>

            <section className="panel">
              <h2 style={{ fontSize: "1.4rem" }}>2. Payment method</h2>
              {!codAllowed && (
                <div className="demo-box" id="cod-advance-only-notice" style={{ marginBottom: "0.9rem", fontSize: "0.88rem" }}>
                  <strong>Advance Payment Required:</strong> Cash on Delivery (COD) is not enabled for{" "}
                  <strong>{advanceOnlyItems.join(", ")}</strong>. Please complete advance payment via{" "}
                  <strong>Card (1-Click)</strong>, <strong>Easypaisa</strong>, or <strong>Bank Transfer</strong> to process your order.
                </div>
              )}
              <div className="pay-options" role="radiogroup">
                {availablePaymentMethods.map((m) => (
                  <div key={m.id} className={`pay-option ${effectiveMethod === m.id ? "selected" : ""}`}>
                    <label className="pay-option-head" htmlFor={`pay-${m.id}`}>
                      <input
                        type="radio"
                        id={`pay-${m.id}`}
                        name="payment"
                        value={m.id}
                        checked={effectiveMethod === m.id}
                        onChange={() => {
                          setMethod(m.id);
                          setError("");
                        }}
                      />
                      <div>
                        <strong>{m.id === "CARD" && savedCards.length === 0 ? "Credit / Debit Card" : m.label}</strong>
                        <p>{m.note}</p>
                      </div>
                    </label>

                    {effectiveMethod === "CARD" && m.id === "CARD" && (
                      <div className="pay-option-body">
                        {savedCards.length > 0 && (
                          <div style={{ display: "grid", gap: "0.45rem" }}>
                            {savedCards.map((c) => (
                              <label
                                key={c.id}
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "0.6rem",
                                  padding: "0.6rem 0.75rem",
                                  borderRadius: "var(--radius-sm)",
                                  border: selectedCardId === String(c.id) ? "1.5px solid var(--brass)" : "1px solid var(--line)",
                                  background: "var(--surface)",
                                  cursor: "pointer",
                                }}
                              >
                                <input
                                  type="radio"
                                  name="savedCard"
                                  checked={selectedCardId === String(c.id)}
                                  onChange={() => setSelectedCardId(String(c.id))}
                                />
                                <span style={{ fontWeight: 600 }}>{formatCardLabel(c)}</span>
                                {c.isDefault && <span className="badge badge-PAID" style={{ marginLeft: "auto" }}>Default</span>}
                              </label>
                            ))}
                            <label
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "0.6rem",
                                padding: "0.55rem 0.75rem",
                                borderRadius: "var(--radius-sm)",
                                border: selectedCardId === "new" ? "1.5px solid var(--brass)" : "1px solid var(--line)",
                                cursor: "pointer",
                              }}
                            >
                              <input
                                type="radio"
                                name="savedCard"
                                checked={selectedCardId === "new"}
                                onChange={() => setSelectedCardId("new")}
                              />
                              <span>+ Use a different Visa / Mastercard / PayPak card</span>
                            </label>
                          </div>
                        )}

                        {(savedCards.length === 0 || selectedCardId === "new") && (
                          <div className="form-grid" style={{ paddingTop: "0.25rem" }}>
                            <div className="field full">
                              <label htmlFor="co-cc-name">Cardholder name *</label>
                              <input
                                id="co-cc-name"
                                className="input"
                                required
                                placeholder="Name on card"
                                value={newCard.holderName}
                                onChange={(e) => setNewCard((c) => ({ ...c, holderName: e.target.value }))}
                                autoComplete="cc-name"
                              />
                            </div>
                            <div className="field full">
                              <label htmlFor="co-cc-num" style={{ display: "flex", justifyContent: "space-between" }}>
                                <span>Card number *</span>
                                {newCard.number.replace(/\D/g, "").length >= 1 && <span className="eyebrow">{cardBrand}</span>}
                              </label>
                              <input
                                id="co-cc-num"
                                className="input"
                                required
                                inputMode="numeric"
                                placeholder="4242 4242 4242 4242"
                                value={newCard.number}
                                onChange={(e) => setNewCard((c) => ({ ...c, number: formatCardNumber(e.target.value) }))}
                                autoComplete="cc-number"
                              />
                            </div>
                            <div className="field">
                              <label htmlFor="co-cc-mm">Expiry MM *</label>
                              <input
                                id="co-cc-mm"
                                className="input"
                                required
                                inputMode="numeric"
                                maxLength={2}
                                placeholder="08"
                                value={newCard.expMonth}
                                onChange={(e) => setNewCard((c) => ({ ...c, expMonth: e.target.value.replace(/\D/g, "").slice(0, 2) }))}
                                autoComplete="cc-exp-month"
                              />
                            </div>
                            <div className="field">
                              <label htmlFor="co-cc-yy">Expiry YYYY *</label>
                              <input
                                id="co-cc-yy"
                                className="input"
                                required
                                inputMode="numeric"
                                maxLength={4}
                                placeholder="2028"
                                value={newCard.expYear}
                                onChange={(e) => setNewCard((c) => ({ ...c, expYear: e.target.value.replace(/\D/g, "").slice(0, 4) }))}
                                autoComplete="cc-exp-year"
                              />
                            </div>
                            <div className="field">
                              <label htmlFor="co-cc-cvv">CVV *</label>
                              <input
                                id="co-cc-cvv"
                                type="password"
                                className="input"
                                required
                                inputMode="numeric"
                                maxLength={4}
                                placeholder="•••"
                                value={newCard.cvv}
                                onChange={(e) => setNewCard((c) => ({ ...c, cvv: e.target.value.replace(/\D/g, "").slice(0, 4) }))}
                                autoComplete="cc-csc"
                              />
                            </div>
                            {user && (
                              <label className="field full" style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: "0.5rem", cursor: "pointer" }}>
                                <input type="checkbox" checked={saveCard} onChange={(e) => setSaveCard(e.target.checked)} />
                                <span style={{ fontSize: "0.88rem" }}>Save this card securely for <strong>1-Click Checkout</strong> on future orders</span>
                              </label>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {effectiveMethod === m.id && m.needsRef && (
                      <div className="pay-option-body">
                        <div className="pay-transfer-box">
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                            <span>
                              <strong>Amount to transfer:</strong> {formatPKR(total)}
                            </span>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => copyPaymentDetails(m.id, m.note)}
                            >
                              {copiedMethod === m.id ? "Copied ✓" : "Copy account details"}
                            </button>
                          </div>
                          <span className="muted">{m.note}</span>
                        </div>
                        <div className="field">
                          <label htmlFor="co-payref">
                            {m.id === "EASYPAISA" ? "Easypaisa Transaction ID (TID) *" : "Bank Transfer Reference / TID *"}
                          </label>
                          <input
                            id="co-payref"
                            type="text"
                            className="input"
                            required
                            autoComplete="off"
                            maxLength={64}
                            placeholder={m.id === "EASYPAISA" ? "e.g. 12345678901" : "e.g. IBFT-987654321"}
                            value={paymentRef}
                            onChange={(e) => {
                              setPaymentRef(e.target.value);
                              if (error) setError("");
                            }}
                          />
                          <span className="hint">
                            After sending payment, paste your Transaction ID / Reference No here and click Place order.
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </form>
        )}
      </div>

      <aside className="panel summary">
        <h2 style={{ fontSize: "1.4rem" }}>Your order</h2>
        <div className="mini-lines">
          {items.map((i) => {
            const optGroup = productOptions?.[i.id];
            const choices = optGroup?.options || [];
            return (
              <div key={i.key} style={{ display: "grid", gap: "0.35rem" }}>
                <div className="mini-line">
                  <div className="thumb">
                    <img src={optimizeImageUrl(i.image, 160)} alt="" loading="lazy" decoding="async" />
                    <b>{i.quantity}</b>
                  </div>
                  <span>
                    {i.name}
                    {i.variantLabel && (
                      <div className="muted" style={{ fontSize: "0.78rem" }}>
                        Selected: <strong>{i.variantLabel}</strong>
                      </div>
                    )}
                    {i.customText && <div className="muted" style={{ fontSize: "0.75rem" }}>“{i.customText}”</div>}
                  </span>
                  <span className="price" style={{ fontSize: "0.9rem" }}>
                    {formatPKR(i.price * i.quantity)}
                  </span>
                </div>

                {choices.length > 1 && (
                  <div className="checkout-color-picker">
                    <span className="muted" style={{ fontSize: "0.75rem", fontWeight: 600 }}>
                      Choose colour / variant to deliver:
                    </span>
                    <div className="checkout-color-grid" role="radiogroup" aria-label={`Choose colour for ${i.name}`}>
                      {choices.map((opt, optIdx) => {
                        const isSelected =
                          optGroup.mode === "variants"
                            ? i.variantLabel === opt.label
                            : i.image === opt.image || i.variantLabel === opt.label;
                        const soldOut = opt.stock <= 0;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            disabled={soldOut}
                            className={`checkout-color-chip ${isSelected ? "selected" : ""}`}
                            onClick={() =>
                              updateOption(i.key, {
                                variantLabel: opt.label,
                                image: opt.image,
                                price: opt.price,
                                stock: opt.stock,
                              })
                            }
                          >
                            {opt.image && (
                              <img src={optimizeImageUrl(opt.image, 100)} alt="" loading="lazy" decoding="async" />
                            )}
                            <span>#{optIdx + 1} · {opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="coupon-row">
          <input
            type="text"
            className="input"
            id="co-coupon"
            placeholder="Promo code"
            value={isAutoApplied ? appliedCoupon.code : couponInput}
            onChange={(e) => {
              if (isAutoApplied) setCouponMode("dismissed");
              setCouponInput(e.target.value);
            }}
          />
          {appliedCoupon ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setManualCoupon(null);
                setCouponMode("dismissed");
                setCouponInput("");
                setCouponError("");
              }}
            >
              Remove
            </button>
          ) : (
            <button type="button" className="btn btn-sm" onClick={applyCoupon} disabled={couponBusy} id="apply-coupon">
              {couponBusy ? "…" : "Apply"}
            </button>
          )}
        </div>
        {couponError && <p className="hint" style={{ color: "var(--danger)", marginTop: "0.35rem" }}>{couponError}</p>}
        {appliedCoupon && (
          <div className="alert alert-success" style={{ marginTop: "0.55rem", padding: "0.6rem 0.75rem", fontSize: "0.84rem" }}>
            {isAutoApplied ? (
              <>
                🎉 <strong>{appliedCoupon.firstOrderOnly ? "First-order offer" : "Offer"} applied automatically:</strong>{" "}
                <code>{appliedCoupon.code}</code> ({formatCouponLabel(appliedCoupon)}
                {discount > 0 ? ` · −${formatPKR(discount)}` : ""})
              </>
            ) : (
              <>
                ✓ Promo <strong>{appliedCoupon.code}</strong> applied ({formatCouponLabel(appliedCoupon)}
                {discount > 0 ? ` · −${formatPKR(discount)}` : ""})
              </>
            )}
          </div>
        )}
        {!appliedCoupon && couponMode === "dismissed" && autoOffer && (
          <p className="hint" style={{ marginTop: "0.35rem" }}>
            Eligible offer available: <strong>{autoOffer.code}</strong> ({formatCouponLabel(autoOffer)}).{" "}
            <button
              type="button"
              className="text-btn"
              onClick={() => {
                setCouponMode("auto");
                setCouponError("");
              }}
            >
              Apply automatically
            </button>
          </p>
        )}
        {!appliedCoupon && nextUnlock && (
          <p className="hint" style={{ color: "var(--brass-dark, var(--ink))", marginTop: "0.45rem" }}>
            Add <strong>{formatPKR(nextUnlock.amountNeeded)}</strong> more to automatically unlock{" "}
            <strong>{nextUnlock.code}</strong> ({formatCouponLabel(nextUnlock)})!
          </p>
        )}
        {returningNotice && !appliedCoupon && (
          <p className="hint" style={{ marginTop: "0.35rem" }}>
            {returningNotice}
          </p>
        )}
        {shipping === 0 && subtotal > 0 ? (
          <p className="hint" style={{ color: "var(--success)", marginTop: "0.45rem" }}>
            ✓ <strong>Free delivery unlocked</strong>{couponFreeShipping ? ` via ${appliedCoupon?.code}` : ` (order above ${formatPKR(settings.freeShippingThreshold)})`}!
          </p>
        ) : freeShipRemaining > 0 ? (
          <p className="hint" style={{ marginTop: "0.45rem" }}>
            Add <strong>{formatPKR(freeShipRemaining)}</strong> more to unlock automatic <strong>Free delivery</strong>.
          </p>
        ) : null}

        <div className="summary-row" style={{ marginTop: "0.75rem" }}>
          <span>Subtotal</span>
          <span>{formatPKR(subtotal)}</span>
        </div>
        {discount > 0 && (
          <div className="summary-row" style={{ color: "var(--success)" }}>
            <span>Discount ({appliedCoupon?.code})</span>
            <span>−{formatPKR(discount)}</span>
          </div>
        )}
        <div className="summary-row">
          <span>Delivery</span>
          <span style={shipping === 0 ? { color: "var(--success)", fontWeight: 600 } : undefined}>
            {shipping === 0 ? "Free" : formatPKR(shipping)}
          </span>
        </div>
        <div className="summary-row summary-total">
          <span>Total</span>
          <span>{formatPKR(total)}</span>
        </div>
        {error && (
          <div className="alert alert-error" role="alert" style={{ marginTop: "1rem" }}>
            {error}
          </div>
        )}
        {showFullForm ? (
          <button
            type="submit"
            form="checkout-full-form"
            className="btn btn-brass btn-block"
            style={{ marginTop: "1.25rem" }}
            disabled={loading}
            id="place-order"
          >
            {loading
              ? "Processing…"
              : effectiveMethod === "CARD"
              ? `Pay instantly · ${formatPKR(total)}`
              : `Place order · ${formatPKR(total)}`}
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-brass btn-block"
            style={{ marginTop: "1.25rem" }}
            disabled={expressBusy}
            onClick={runOneClickExpress}
            id="place-order"
          >
            {expressBusy ? "Authorizing…" : `⚡ 1-Click Pay · ${formatPKR(total)}`}
          </button>
        )}
        <p className="hint" style={{ marginTop: "0.75rem", textAlign: "center" }}>
          {effectiveMethod === "CARD"
            ? "Instant card payment — order auto-confirms & email receipt sent immediately."
            : effectiveMethod === "COD"
            ? "Pay in cash when your order arrives."
            : "Your order is verified & confirmed online with email updates."}
        </p>
      </aside>
    </div>
  );
}

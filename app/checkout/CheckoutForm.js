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
import { detectCardBrand, expectedCvvLength, formatCardLabel, formatCardNumber, validateCardInput } from "@/lib/card-utils";
import { PAKISTAN_BANKS, extractBankAccountNumber, validateBankTransferInput } from "@/lib/payment-validation";
import { getCitiesForProvince, validateCityInProvince } from "@/lib/pakistan-locations";
import {
  sanitizeNameInput,
  sanitizePhoneInput,
  validateEmail,
  validateFullName,
  validatePakPhone,
  validateStreetAddress,
} from "@/lib/auth-validation";
import { fetchJson, makeIdempotencyKey } from "@/lib/fetch-safe";

export default function CheckoutForm({
  user,
  savedCards = [],
  settings,
  paymentGateway = { live: false, provider: "none", label: "" },
  initialIsFirstOrder = true,
  autoCoupons = [],
}) {
  const { items, ready, subtotal, clear, syncWithServer, productOptions, updateOption } = useCart();
  const router = useRouter();
  const paymentMethods = buildPaymentMethods(settings);
  const cardEnabled = Boolean(settings?.cardPaymentEnabled);
  const cardGatewayLive = Boolean(cardEnabled && paymentGateway?.live);

  const defaultCard = savedCards.find((c) => c.isDefault) || savedCards[0] || null;
  const hasCompleteAddress = Boolean(user?.address && user?.city && user?.province && isValidPakPhone(user?.phone));
  const expressReady = Boolean(cardGatewayLive && user && hasCompleteAddress && defaultCard);

  const [form, setForm] = useState({
    name: user?.name || "",
    email: user?.email || "",
    phone: user?.phone || "",
    province: user?.province || "",
    city: user?.city || "",
    address: user?.address || "",
    notes: "",
  });

  const [method, setMethod] = useState(() => (cardGatewayLive ? "CARD" : "COD"));
  const [selectedCardId, setSelectedCardId] = useState(defaultCard ? String(defaultCard.id) : "new");
  const [newCard, setNewCard] = useState({
    holderName: user?.name || "",
    number: "",
    expMonth: "",
    expYear: "",
    cvv: "",
  });
  const [cardTouched, setCardTouched] = useState(false);
  const [saveCard, setSaveCard] = useState(Boolean(user));
  const [senderBank, setSenderBank] = useState("");
  const [senderName, setSenderName] = useState(user?.name || "");
  const [receiptImage, setReceiptImage] = useState("");
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [bankTouched, setBankTouched] = useState(false);
  const [nameTouched, setNameTouched] = useState(false);
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [addressTouched, setAddressTouched] = useState(false);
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
  const effectiveMethod =
    !codAllowed && method === "COD"
      ? cardGatewayLive
        ? "CARD"
        : "BANK"
      : !cardEnabled && method === "CARD"
      ? codAllowed
        ? "COD"
        : "BANK"
      : method;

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

  const set = (k) => (e) => {
    let val = e.target.value;
    if (k === "name") val = sanitizeNameInput(val);
    if (k === "phone") val = sanitizePhoneInput(val);
    setForm((f) => ({ ...f, [k]: val }));
    if (error) setError("");
  };
  const provinceCities = form.province ? getCitiesForProvince(form.province) : [];
  const nameCheck = nameTouched || form.name.trim().length > 0 ? validateFullName(form.name) : null;
  const phoneCheck = phoneTouched || form.phone.trim().length > 0 ? validatePakPhone(form.phone, { required: true }) : null;
  const emailCheck = emailTouched || form.email.trim().length > 0 ? validateEmail(form.email) : null;
  const cityCheck =
    form.province && form.city.trim().length >= 2 ? validateCityInProvince(form.city, form.province) : null;
  const addressCheck =
    addressTouched || form.address.trim().length > 0
      ? validateStreetAddress(form.address, {
          name: form.name,
          email: form.email,
          phone: form.phone,
          accountName: user?.name || "",
          accountEmail: user?.email || "",
          accountPhone: user?.phone || "",
          city: form.city,
          province: form.province,
        })
      : null;
  const selected = availablePaymentMethods.find((m) => m.id === effectiveMethod);
  const cardBrand = detectCardBrand(newCard.number);
  const reqCvvLen = expectedCvvLength(cardBrand);
  const liveCardValidation =
    effectiveMethod === "CARD" && (savedCards.length === 0 || selectedCardId === "new")
      ? validateCardInput(newCard)
      : null;
  const liveBankValidation =
    effectiveMethod === "BANK"
      ? validateBankTransferInput(
          { senderBank, senderName, receiptImage },
          { requireSenderDetails: true, requireReceipt: true, requireRef: false }
        )
      : null;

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

  async function uploadBankReceipt(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingReceipt(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const { ok, data, error: reqErr } = await fetchJson("/api/upload/custom", {
        method: "POST",
        body: fd,
        timeoutMs: 30_000,
      });
      if (!ok) {
        setError(reqErr || "Could not upload payment receipt. Please try JPG, PNG, or WebP (max 5 MB).");
      } else {
        setReceiptImage(data.url);
        setBankTouched(true);
      }
    } finally {
      setUploadingReceipt(false);
      e.target.value = "";
    }
  }

  async function copyBankAccountOnly(methodId, noteText) {
    const accountOnly = extractBankAccountNumber(noteText);
    if (!accountOnly) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(accountOnly);
      } else {
        const ta = document.createElement("textarea");
        ta.value = accountOnly;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopiedMethod(methodId);
      setTimeout(() => setCopiedMethod((cur) => (cur === methodId ? "" : cur)), 2500);
    } catch {}
  }

  async function runOneClickExpress() {
    if (!defaultCard || expressBusy || loading) return;
    setError("");
    setExpressBusy(true);
    if (!idemKeyRef.current) idemKeyRef.current = makeIdempotencyKey("express");
    const { ok, status, data, error: reqErr } = await fetchJson("/api/orders/express", {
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
      if (status === 401) {
        router.push("/login?next=/checkout&reason=checkout");
        return;
      }
      setShowFullForm(true);
      return setError(reqErr || "Express checkout could not complete.");
    }
    clear();
    if (data.gatewayRedirectUrl) {
      window.location.href = data.gatewayRedirectUrl;
      return;
    }
    const qs = data.accessToken ? `?token=${encodeURIComponent(data.accessToken)}` : "";
    router.push(`/order/${data.orderNo}${qs}`);
  }

  async function submit(e) {
    e.preventDefault();
    if (loading || expressBusy || uploadingReceipt) return;
    setError("");
    setNameTouched(true);
    setPhoneTouched(true);
    setEmailTouched(true);
    const nameRes = validateFullName(form.name);
    if (!nameRes.ok) return setError(nameRes.error);
    const phoneRes = validatePakPhone(form.phone, { required: true });
    if (!phoneRes.ok) return setError(phoneRes.error);
    const emailRes = validateEmail(form.email);
    if (!emailRes.ok) return setError(emailRes.error);
    if (!PROVINCES.includes(form.province)) return setError("Please select your province first.");
    const locCheck = validateCityInProvince(form.city, form.province);
    if (!locCheck.ok) return setError(locCheck.error);
    setAddressTouched(true);
    const addrCheck = validateStreetAddress(form.address, {
      name: form.name,
      email: form.email,
      phone: form.phone,
      accountName: user?.name || "",
      accountEmail: user?.email || "",
      accountPhone: user?.phone || "",
      city: form.city,
      province: form.province,
    });
    if (!addrCheck.ok) return setError(addrCheck.error);
    if (form.notes.trim().length < 2) return setError("Please enter a nearby landmark or delivery instructions in Order notes.");

    if (effectiveMethod === "BANK") {
      setBankTouched(true);
      const bankCheck = validateBankTransferInput(
        { senderBank, senderName, receiptImage },
        { requireSenderDetails: true, requireReceipt: true, requireRef: false }
      );
      if (!bankCheck.ok) {
        return setError(bankCheck.error);
      }
    }

    const usingSavedCard = effectiveMethod === "CARD" && selectedCardId !== "new";
    if (effectiveMethod === "CARD" && !usingSavedCard) {
      setCardTouched(true);
      const cardCheck = validateCardInput(newCard);
      if (!cardCheck.valid) {
        return setError(cardCheck.error);
      }
    }

    setLoading(true);
    if (!idemKeyRef.current) idemKeyRef.current = makeIdempotencyKey("order");
    const { ok, status, data, error: reqErr } = await fetchJson("/api/orders", {
      method: "POST",
      headers: { "Idempotency-Key": idemKeyRef.current },
      body: JSON.stringify({
        ...form,
        paymentMethod: effectiveMethod,
        receiptImage: effectiveMethod === "BANK" ? receiptImage : "",
        senderBank: effectiveMethod === "BANK" ? senderBank : "",
        senderName: effectiveMethod === "BANK" ? senderName : "",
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
      if (status === 401) {
        router.push("/login?next=/checkout&reason=checkout");
        return;
      }
      return setError(reqErr || "Something went wrong. Please try again.");
    }
    clear();
    if (data.gatewayRedirectUrl) {
      window.location.href = data.gatewayRedirectUrl;
      return;
    }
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
                  <input
                    id="co-name"
                    className="input"
                    required
                    minLength={3}
                    maxLength={50}
                    placeholder="Letters & spaces only, e.g. Muhammad Ali"
                    value={form.name}
                    onChange={set("name")}
                    onBlur={() => setNameTouched(true)}
                    autoComplete="name"
                    aria-invalid={Boolean(nameCheck && !nameCheck.ok)}
                  />
                  {nameCheck && !nameCheck.ok && (
                    <span className="hint" id="co-name-error" role="alert" style={{ color: "var(--danger)", marginTop: "0.2rem" }}>
                      {nameCheck.error}
                    </span>
                  )}
                </div>
                <div className="field">
                  <label htmlFor="co-phone">Mobile number *</label>
                  <input
                    id="co-phone"
                    className="input"
                    required
                    inputMode="tel"
                    maxLength={16}
                    placeholder="03XX XXXXXXX"
                    value={form.phone}
                    onChange={set("phone")}
                    onBlur={() => setPhoneTouched(true)}
                    autoComplete="tel"
                    aria-invalid={Boolean(phoneCheck && !phoneCheck.ok)}
                  />
                  {phoneCheck && !phoneCheck.ok && (
                    <span className="hint" id="co-phone-error" role="alert" style={{ color: "var(--danger)", marginTop: "0.2rem" }}>
                      {phoneCheck.error}
                    </span>
                  )}
                </div>
                <div className="field">
                  <label htmlFor="co-email">Email address *</label>
                  <input
                    id="co-email"
                    className="input"
                    type="email"
                    required
                    maxLength={254}
                    placeholder="For order receipt & tracking"
                    value={form.email}
                    onChange={set("email")}
                    onBlur={() => setEmailTouched(true)}
                    autoComplete="email"
                    aria-invalid={Boolean(emailCheck && !emailCheck.ok)}
                  />
                  {emailCheck && !emailCheck.ok && (
                    <span className="hint" id="co-email-error" role="alert" style={{ color: "var(--danger)", marginTop: "0.2rem" }}>
                      {emailCheck.error}
                    </span>
                  )}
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
                    maxLength={300}
                    placeholder="House #, street, block / sector, mohalla / area"
                    value={form.address}
                    onChange={(e) => {
                      setForm((f) => ({ ...f, address: e.target.value }));
                      if (error) setError("");
                    }}
                    onBlur={() => setAddressTouched(true)}
                    autoComplete="street-address"
                    aria-invalid={Boolean(addressCheck && !addressCheck.ok)}
                  />
                  {addressCheck && !addressCheck.ok ? (
                    <span className="hint" id="co-address-error" role="alert" style={{ color: "var(--danger)", marginTop: "0.2rem" }}>
                      {addressCheck.error}
                    </span>
                  ) : (
                    <span className="hint">Enter house #, street, and block/area (do not enter your name, email, or phone number).</span>
                  )}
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
                  {cardEnabled ? (
                    <>
                      <strong>Credit / Debit Card</strong> or <strong>Bank Transfer</strong>
                    </>
                  ) : (
                    <strong>Bank Transfer</strong>
                  )}{" "}
                  to process your order.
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
                        {!cardGatewayLive && (
                          <div className="alert alert-error" id="card-gateway-warning" style={{ fontSize: "0.85rem", marginBottom: "0.5rem" }}>
                            <strong>Live Card Gateway Not Connected Yet:</strong> Real automatic card charges require Safepay Pakistan or Stripe Merchant keys in Admin Settings. Please use <strong>Bank Transfer</strong> or <strong>Cash on Delivery</strong> for now.
                          </div>
                        )}
                        {cardGatewayLive && (
                          <div className="demo-box" style={{ fontSize: "0.84rem", marginBottom: "0.5rem" }}>
                            <strong>3D Secure Live Card Payment ({paymentGateway.provider === "safepay" ? "Safepay Pakistan" : "Stripe"}):</strong>{" "}
                            You will verify with your bank&apos;s 3D Secure OTP so funds are safely deducted and settled directly to Metal Canvas.
                          </div>
                        )}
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
                                placeholder="Full name as printed on card"
                                value={newCard.holderName}
                                onChange={(e) => {
                                  setNewCard((c) => ({ ...c, holderName: sanitizeNameInput(e.target.value) }));
                                  setCardTouched(true);
                                }}
                                autoComplete="cc-name"
                              />
                              {cardTouched && liveCardValidation?.fieldErrors?.holderName && (
                                <span className="hint" style={{ color: "var(--danger)", fontWeight: 600 }}>
                                  {liveCardValidation.fieldErrors.holderName}
                                </span>
                              )}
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
                                placeholder="16-digit Visa / Mastercard / PayPak"
                                value={newCard.number}
                                onChange={(e) => {
                                  setNewCard((c) => ({ ...c, number: formatCardNumber(e.target.value) }));
                                  setCardTouched(true);
                                }}
                                autoComplete="cc-number"
                              />
                              {cardTouched && newCard.number.trim() && liveCardValidation?.fieldErrors?.number && (
                                <span className="hint" style={{ color: "var(--danger)", fontWeight: 600 }}>
                                  {liveCardValidation.fieldErrors.number}
                                </span>
                              )}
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
                                onChange={(e) => {
                                  setNewCard((c) => ({ ...c, expMonth: e.target.value.replace(/\D/g, "").slice(0, 2) }));
                                  setCardTouched(true);
                                }}
                                autoComplete="cc-exp-month"
                              />
                              {cardTouched && newCard.expMonth && liveCardValidation?.fieldErrors?.expMonth && (
                                <span className="hint" style={{ color: "var(--danger)", fontWeight: 600 }}>
                                  {liveCardValidation.fieldErrors.expMonth}
                                </span>
                              )}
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
                                onChange={(e) => {
                                  setNewCard((c) => ({ ...c, expYear: e.target.value.replace(/\D/g, "").slice(0, 4) }));
                                  setCardTouched(true);
                                }}
                                autoComplete="cc-exp-year"
                              />
                              {cardTouched && newCard.expYear && liveCardValidation?.fieldErrors?.expYear && (
                                <span className="hint" style={{ color: "var(--danger)", fontWeight: 600 }}>
                                  {liveCardValidation.fieldErrors.expYear}
                                </span>
                              )}
                            </div>
                            <div className="field">
                              <label htmlFor="co-cc-cvv">CVV ({reqCvvLen} digits) *</label>
                              <input
                                id="co-cc-cvv"
                                type="password"
                                className="input"
                                required
                                inputMode="numeric"
                                maxLength={reqCvvLen}
                                placeholder={reqCvvLen === 4 ? "••••" : "•••"}
                                value={newCard.cvv}
                                onChange={(e) => {
                                  setNewCard((c) => ({ ...c, cvv: e.target.value.replace(/\D/g, "").slice(0, reqCvvLen) }));
                                  setCardTouched(true);
                                }}
                                autoComplete="cc-csc"
                              />
                              {cardTouched && newCard.cvv && liveCardValidation?.fieldErrors?.cvv && (
                                <span className="hint" style={{ color: "var(--danger)", fontWeight: 600 }}>
                                  {liveCardValidation.fieldErrors.cvv}
                                </span>
                              )}
                            </div>
                            {liveCardValidation?.valid && (
                              <div className="field full">
                                <span className="hint" style={{ color: "var(--success)", fontWeight: 700 }}>
                                  ✓ {liveCardValidation.card.brand} •••• {liveCardValidation.card.last4} format verified
                                </span>
                              </div>
                            )}
                            {user && (
                              <label className="field full" style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: "0.5rem", cursor: "pointer" }}>
                                <input type="checkbox" checked={saveCard} onChange={(e) => setSaveCard(e.target.checked)} />
                                <span style={{ fontSize: "0.88rem" }}>Save this card securely for future orders</span>
                              </label>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {effectiveMethod === m.id && m.needsRef && (() => {
                      const bankAccountOnly = extractBankAccountNumber(m.note);
                      return (
                      <div className="pay-option-body">
                        <div className="pay-transfer-box">
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                            <span>
                              <strong>Amount to transfer:</strong> {formatPKR(total)}
                            </span>
                            {bankAccountOnly && (
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                id="co-copy-bank-account"
                                onClick={() => copyBankAccountOnly(m.id, m.note)}
                              >
                                {copiedMethod === m.id ? "Account copied ✓" : "Copy account no."}
                              </button>
                            )}
                          </div>
                          {bankAccountOnly && (
                            <div style={{ fontSize: "0.86rem", fontWeight: 700, letterSpacing: "0.02em" }}>
                              Account / IBAN: <code style={{ userSelect: "all" }}>{bankAccountOnly}</code>
                            </div>
                          )}
                          <span className="muted">{m.note}</span>
                        </div>
                        <div className="form-grid" style={{ paddingTop: "0.35rem" }}>
                          <div className="field">
                            <label htmlFor="co-sender-bank">Your Bank (Transferred From) *</label>
                            <select
                              id="co-sender-bank"
                              className="select"
                              required
                              value={senderBank}
                              onChange={(e) => {
                                setSenderBank(e.target.value);
                                setBankTouched(true);
                                if (error) setError("");
                              }}
                            >
                              <option value="">Select your bank…</option>
                              {PAKISTAN_BANKS.map((bk) => (
                                <option key={bk} value={bk}>
                                  {bk}
                                </option>
                              ))}
                            </select>
                            {bankTouched && liveBankValidation?.fieldErrors?.senderBank && (
                              <span className="hint" style={{ color: "var(--danger)", fontWeight: 600 }}>
                                {liveBankValidation.fieldErrors.senderBank}
                              </span>
                            )}
                          </div>
                          <div className="field">
                            <label htmlFor="co-sender-name">Sender Account Title *</label>
                            <input
                              id="co-sender-name"
                              type="text"
                              className="input"
                              required
                              placeholder="Name on sending bank account"
                              value={senderName}
                              onChange={(e) => {
                                setSenderName(sanitizeNameInput(e.target.value));
                                setBankTouched(true);
                                if (error) setError("");
                              }}
                            />
                            {bankTouched && liveBankValidation?.fieldErrors?.senderName && (
                              <span className="hint" style={{ color: "var(--danger)", fontWeight: 600 }}>
                                {liveBankValidation.fieldErrors.senderName}
                              </span>
                            )}
                          </div>
                          <div className="field full">
                            <label htmlFor="co-pay-receipt">
                              Upload Bank Payment Receipt / Screenshot * (Required — JPG, PNG, WebP)
                            </label>
                            <input
                              id="co-pay-receipt"
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={uploadBankReceipt}
                              disabled={uploadingReceipt || loading}
                            />
                            {uploadingReceipt && <span className="hint">Uploading payment receipt…</span>}
                            {receiptImage && (
                              <div className="payment-receipt-preview">
                                <a href={receiptImage} target="_blank" rel="noreferrer">
                                  <img
                                    src={optimizeImageUrl(receiptImage, 220)}
                                    alt="Uploaded bank transfer receipt"
                                    loading="lazy"
                                    decoding="async"
                                  />
                                </a>
                                <div style={{ display: "grid", gap: "0.25rem", minWidth: 0 }}>
                                  <strong style={{ fontSize: "0.84rem", color: "var(--success)" }}>
                                    ✓ Payment receipt attached
                                  </strong>
                                  <button
                                    type="button"
                                    className="text-btn"
                                    style={{ justifySelf: "start", color: "var(--danger)", fontSize: "0.8rem" }}
                                    onClick={() => {
                                      setReceiptImage("");
                                      setBankTouched(true);
                                    }}
                                  >
                                    Remove / upload different receipt
                                  </button>
                                </div>
                              </div>
                            )}
                            {bankTouched && liveBankValidation?.fieldErrors?.receiptImage ? (
                              <span className="hint" style={{ color: "var(--danger)", fontWeight: 600 }}>
                                {liveBankValidation.fieldErrors.receiptImage}
                              </span>
                            ) : liveBankValidation?.ok ? (
                              <span className="hint" style={{ color: "var(--success)", fontWeight: 700 }}>
                                ✓ Bank transfer receipt attached — store owner will verify credit in bank before dispatch.
                              </span>
                            ) : (
                              <span className="hint">
                                Transfer {formatPKR(total)} to our bank account above, then upload a clear screenshot or photo of your payment receipt (required).
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      );
                    })()}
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
            disabled={loading || uploadingReceipt}
            id="place-order"
          >
            {uploadingReceipt
              ? "Uploading receipt…"
              : loading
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

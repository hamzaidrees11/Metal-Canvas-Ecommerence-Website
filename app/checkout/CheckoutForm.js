"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "@/components/CartProvider";
import { PROVINCES, buildPaymentMethods, formatPKR, isValidPakPhone, shippingFor } from "@/lib/store";

export default function CheckoutForm({ user, settings }) {
  const { items, ready, subtotal, clear, syncWithServer } = useCart();
  const router = useRouter();
  const paymentMethods = buildPaymentMethods(settings);

  const [form, setForm] = useState({
    name: user?.name || "",
    email: user?.email || "",
    phone: user?.phone || "",
    address: user?.address || "",
    city: user?.city || "",
    province: user?.province || "Punjab",
    postalCode: user?.postalCode || "",
    notes: "",
  });
  const [method, setMethod] = useState("COD");
  const [paymentRef, setPaymentRef] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponError, setCouponError] = useState("");
  const [couponBusy, setCouponBusy] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (ready) syncWithServer();
  }, [ready, syncWithServer]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const selected = paymentMethods.find((m) => m.id === method);

  const discount = appliedCoupon ? appliedCoupon.discount : 0;
  const discountedSubtotal = Math.max(0, subtotal - discount);
  const shipping = shippingFor(discountedSubtotal, settings.freeShippingThreshold, settings.shippingFee);
  const total = discountedSubtotal + shipping;

  async function applyCoupon() {
    if (!couponInput.trim()) return;
    setCouponError("");
    setCouponBusy(true);
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: couponInput.trim(), subtotal }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAppliedCoupon(null);
        setCouponError(data.error || "Invalid promo code.");
      } else {
        setAppliedCoupon({ code: data.coupon.code, discount: data.discount });
        setCouponInput(data.coupon.code);
      }
    } finally {
      setCouponBusy(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (!isValidPakPhone(form.phone)) return setError("Enter a valid Pakistani mobile number, e.g. 03001234567.");
    if (selected.needsRef && paymentRef.trim().length < 4)
      return setError(`Please enter your ${selected.label} transaction ID.`);

    setLoading(true);
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        paymentMethod: method,
        paymentRef,
        couponCode: appliedCoupon?.code || "",
        items: items.map((i) => ({
          productId: i.id,
          quantity: i.quantity,
          variantLabel: i.variantLabel || null,
          customText: i.customText || null,
          customImage: i.customImage || null,
        })),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setLoading(false);
      return setError(data.error || "Something went wrong. Please try again.");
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
    <form className="cart-layout" onSubmit={submit} noValidate={false}>
      <div className="checkout-steps">
        {!user && (
          <div className="demo-box">
            Have an account?{" "}
            <Link href="/login?next=/checkout" className="link">
              Log in
            </Link>{" "}
            to auto-fill your saved address — or continue as a guest.
          </div>
        )}

        <section className="panel">
          <h2 style={{ fontSize: "1.4rem" }}>1. Delivery details</h2>
          <div className="form-grid">
            <div className="field full">
              <label htmlFor="co-name">Full name *</label>
              <input id="co-name" className="input" required value={form.name} onChange={set("name")} autoComplete="name" />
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
              <label htmlFor="co-email">Email *</label>
              <input id="co-email" className="input" type="email" required value={form.email} onChange={set("email")} autoComplete="email" />
            </div>
            <div className="field full">
              <label htmlFor="co-address">Address *</label>
              <input
                id="co-address"
                className="input"
                required
                placeholder="House #, street, block / sector, area"
                value={form.address}
                onChange={set("address")}
                autoComplete="street-address"
              />
            </div>
            <div className="field">
              <label htmlFor="co-city">City *</label>
              <input id="co-city" className="input" required placeholder="e.g. Lahore" value={form.city} onChange={set("city")} list="pk-cities" />
              <datalist id="pk-cities">
                {["Lahore", "Karachi", "Islamabad", "Rawalpindi", "Faisalabad", "Multan", "Peshawar", "Quetta", "Sialkot", "Gujranwala", "Hyderabad", "Abbottabad"].map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div className="field">
              <label htmlFor="co-province">Province *</label>
              <select id="co-province" className="select" value={form.province} onChange={set("province")}>
                {PROVINCES.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="co-postal">Postal code</label>
              <input id="co-postal" className="input" inputMode="numeric" value={form.postalCode} onChange={set("postalCode")} />
            </div>
            <div className="field full">
              <label htmlFor="co-notes">Order notes</label>
              <textarea
                id="co-notes"
                className="textarea"
                placeholder="Delivery instructions, landmark, gift note, etc."
                value={form.notes}
                onChange={set("notes")}
              />
            </div>
          </div>
        </section>

        <section className="panel">
          <h2 style={{ fontSize: "1.4rem" }}>2. Payment method</h2>
          <div className="pay-options" role="radiogroup">
            {paymentMethods.map((m) => (
              <label key={m.id} className={`pay-option ${method === m.id ? "selected" : ""}`} htmlFor={`pay-${m.id}`}>
                <input
                  type="radio"
                  id={`pay-${m.id}`}
                  name="payment"
                  value={m.id}
                  checked={method === m.id}
                  onChange={() => setMethod(m.id)}
                />
                <div>
                  <strong>{m.label}</strong>
                  <p>{m.note}</p>
                  {method === m.id && m.needsRef && (
                    <div className="field">
                      <label htmlFor="co-payref">Transaction ID (TID) *</label>
                      <input
                        id="co-payref"
                        className="input"
                        placeholder="e.g. 0123456789"
                        value={paymentRef}
                        onChange={(e) => setPaymentRef(e.target.value)}
                      />
                      <span className="hint">We verify your payment before dispatch — usually within a few hours.</span>
                    </div>
                  )}
                </div>
              </label>
            ))}
          </div>
        </section>
      </div>

      <aside className="panel summary">
        <h2 style={{ fontSize: "1.4rem" }}>Your order</h2>
        <div className="mini-lines">
          {items.map((i) => (
            <div className="mini-line" key={i.key}>
              <div className="thumb">
                <img src={i.image} alt="" />
                <b>{i.quantity}</b>
              </div>
              <span>
                {i.name}
                {i.variantLabel && <div className="muted" style={{ fontSize: "0.78rem" }}>{i.variantLabel}</div>}
                {i.customText && <div className="muted" style={{ fontSize: "0.75rem" }}>“{i.customText}”</div>}
              </span>
              <span className="price" style={{ fontSize: "0.9rem" }}>
                {formatPKR(i.price * i.quantity)}
              </span>
            </div>
          ))}
        </div>

        <div className="coupon-row">
          <input
            type="text"
            className="input"
            id="co-coupon"
            placeholder="Promo code (e.g. WELCOME10)"
            value={couponInput}
            onChange={(e) => setCouponInput(e.target.value)}
          />
          {appliedCoupon ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setAppliedCoupon(null);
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
          <p className="hint" style={{ color: "var(--success)", marginTop: "0.35rem" }}>
            Promo <strong>{appliedCoupon.code}</strong> applied (−{formatPKR(appliedCoupon.discount)})
          </p>
        )}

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
          <span>{shipping === 0 ? "Free" : formatPKR(shipping)}</span>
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
        <button type="submit" className="btn btn-brass btn-block" style={{ marginTop: "1.25rem" }} disabled={loading} id="place-order">
          {loading ? "Placing order…" : `Place order · ${formatPKR(total)}`}
        </button>
        <p className="hint" style={{ marginTop: "0.75rem", textAlign: "center" }}>
          {method === "COD" ? "Pay in cash when your order arrives." : "Your order is confirmed once payment is verified."}
        </p>
      </aside>
    </form>
  );
}

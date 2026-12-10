"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { detectCardBrand, formatCardNumber, validateCardInput } from "@/lib/card-utils";
import { sanitizeNameInput } from "@/lib/auth-validation";

export default function SavedCardsManager({ initialCards = [], hasSavedAddress = false }) {
  const router = useRouter();
  const [cards, setCards] = useState(initialCards);
  const [showAdd, setShowAdd] = useState(initialCards.length === 0);
  const [form, setForm] = useState({
    holderName: "",
    number: "",
    expMonth: "",
    expYear: "",
    cvv: "",
    isDefault: true,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const brand = detectCardBrand(form.number);
  const expressReady = hasSavedAddress && cards.length > 0;

  async function addCard(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    const check = validateCardInput(form);
    if (!check.valid) {
      setError(check.error);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/account/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save card.");
        return;
      }
      setCards((prev) => {
        const cleaned = prev.filter((c) => c.id !== data.card.id).map((c) => (data.card.isDefault ? { ...c, isDefault: false } : c));
        return [data.card, ...cleaned];
      });
      setForm({ holderName: "", number: "", expMonth: "", expYear: "", cvv: "", isDefault: true });
      setShowAdd(false);
      setNotice(`${data.card.brand} •••• ${data.card.last4} saved for 1-Click Checkout ✓`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function setDefault(id) {
    setError("");
    const res = await fetch(`/api/account/cards/${id}`, { method: "PATCH" });
    if (res.ok) {
      setCards((prev) => prev.map((c) => ({ ...c, isDefault: c.id === id })));
      setNotice("Default 1-Click card updated ✓");
      router.refresh();
    }
  }

  async function removeCard(id) {
    if (!confirm("Remove this saved card?")) return;
    setError("");
    const res = await fetch(`/api/account/cards/${id}`, { method: "DELETE" });
    if (res.ok) {
      setCards((prev) => prev.filter((c) => c.id !== id));
      setNotice("Card removed.");
      router.refresh();
    }
  }

  return (
    <div className="panel" style={{ display: "grid", gap: "0.95rem" }} id="saved-cards">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
        <div>
          <h2 style={{ fontSize: "1.25rem", margin: 0 }}>Saved Cards (1-Click Checkout)</h2>
          <p className="muted" style={{ margin: "0.2rem 0 0", fontSize: "0.84rem" }}>
            Save a Visa, Mastercard, or PayPak card to buy any product in 1 click.
          </p>
        </div>
        {!showAdd && (
          <button type="button" className="btn btn-brass btn-sm" onClick={() => setShowAdd(true)}>
            + Add card
          </button>
        )}
      </div>

      {expressReady ? (
        <div className="alert alert-success" style={{ fontSize: "0.86rem" }}>
          <strong>⚡ 1-Click Express Checkout Active</strong> — Your saved address &amp; default card are ready on every product page!
        </div>
      ) : (
        <div className="demo-box" style={{ fontSize: "0.84rem" }}>
          <strong>Unlock 1-Click Checkout:</strong>{" "}
          {!hasSavedAddress && cards.length === 0
            ? "Save your default delivery address below and add a payment card."
            : !hasSavedAddress
            ? "Save your default delivery address & mobile number below to enable 1-click buying."
            : "Add a payment card below to buy any product with 1 click."}
        </div>
      )}

      {cards.length > 0 && (
        <div style={{ display: "grid", gap: "0.65rem" }}>
          {cards.map((c) => (
            <div key={c.id} className="saved-card-tile">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
                <span className="saved-card-brand">{c.brand}</span>
                {c.isDefault && <span className="badge badge-PAID">DEFAULT 1-CLICK</span>}
              </div>
              <div className="saved-card-num">•••• •••• •••• {c.last4}</div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.82rem", opacity: 0.85, flexWrap: "wrap", gap: "0.5rem" }}>
                <span>
                  {c.holderName} · Exp {String(c.expMonth).padStart(2, "0")}/{String(c.expYear).slice(-2)}
                </span>
                <div style={{ display: "flex", gap: "0.5rem" }}>
                  {!c.isDefault && (
                    <button type="button" className="text-btn" style={{ color: "var(--brass-light)" }} onClick={() => setDefault(c.id)}>
                      Set default
                    </button>
                  )}
                  <button type="button" className="text-btn" style={{ color: "#fca5a5" }} onClick={() => removeCard(c.id)}>
                    Remove
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showAdd && (
        <form onSubmit={addCard} style={{ display: "grid", gap: "0.75rem", paddingTop: cards.length ? "0.75rem" : 0, borderTop: cards.length ? "1px solid var(--line)" : undefined }}>
          <div className="field">
            <label htmlFor="sc-holder">Name on card *</label>
            <input
              id="sc-holder"
              className="input"
              required
              placeholder="e.g. Hamza Idrees"
              value={form.holderName}
              onChange={(e) => setForm((f) => ({ ...f, holderName: sanitizeNameInput(e.target.value) }))}
              autoComplete="cc-name"
            />
          </div>
          <div className="field">
            <label htmlFor="sc-num" style={{ display: "flex", justifyContent: "space-between" }}>
              <span>Card number *</span>
              {form.number.replace(/\D/g, "").length >= 1 && <span className="eyebrow">{brand}</span>}
            </label>
            <input
              id="sc-num"
              className="input"
              required
              inputMode="numeric"
              placeholder="4242 4242 4242 4242"
              value={form.number}
              onChange={(e) => setForm((f) => ({ ...f, number: formatCardNumber(e.target.value) }))}
              autoComplete="cc-number"
            />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "0.55rem" }}>
            <div className="field">
              <label htmlFor="sc-mm">Exp MM *</label>
              <input
                id="sc-mm"
                className="input"
                required
                inputMode="numeric"
                maxLength={2}
                placeholder="08"
                value={form.expMonth}
                onChange={(e) => setForm((f) => ({ ...f, expMonth: e.target.value.replace(/\D/g, "").slice(0, 2) }))}
                autoComplete="cc-exp-month"
              />
            </div>
            <div className="field">
              <label htmlFor="sc-yy">Exp YYYY *</label>
              <input
                id="sc-yy"
                className="input"
                required
                inputMode="numeric"
                maxLength={4}
                placeholder="2028"
                value={form.expYear}
                onChange={(e) => setForm((f) => ({ ...f, expYear: e.target.value.replace(/\D/g, "").slice(0, 4) }))}
                autoComplete="cc-exp-year"
              />
            </div>
            <div className="field">
              <label htmlFor="sc-cvv">CVV *</label>
              <input
                id="sc-cvv"
                type="password"
                className="input"
                required
                inputMode="numeric"
                maxLength={4}
                placeholder="•••"
                value={form.cvv}
                onChange={(e) => setForm((f) => ({ ...f, cvv: e.target.value.replace(/\D/g, "").slice(0, 4) }))}
                autoComplete="cc-csc"
              />
            </div>
          </div>

          <p className="hint" style={{ margin: 0 }}>
            🔒 PCI-safe tokenization: full card number &amp; CVV are verified and never stored in our database.
          </p>

          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <button type="submit" className="btn btn-brass btn-sm" disabled={busy} id="save-card-btn">
              {busy ? "Saving…" : "Save card for 1-Click"}
            </button>
            {cards.length > 0 && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowAdd(false)}>
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}
    </div>
  );
}

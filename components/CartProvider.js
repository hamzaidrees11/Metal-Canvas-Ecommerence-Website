"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { FREE_SHIPPING_THRESHOLD, SHIPPING_FEE, formatPKR, optimizeImageUrl, shippingFor } from "@/lib/store";
import { fetchJson } from "@/lib/fetch-safe";

const CartContext = createContext(null);
const KEY = "mc_cart_v2";
const LEGACY_KEY = "mc_cart_v1";
const listeners = new Set();
let cachedRaw = null;
let cachedItems = [];

export function cartKeyFor(item) {
  return `${item.id}|${item.variantLabel || ""}|${item.customText || ""}|${item.customImage || ""}`;
}

function emit() {
  for (const fn of listeners) fn();
}

function subscribe(fn) {
  listeners.add(fn);
  const onStorage = (e) => {
    if (e.key === KEY) fn();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

function getSnapshot() {
  try {
    let raw = localStorage.getItem(KEY);
    if (!raw) {
      const legacy = localStorage.getItem(LEGACY_KEY);
      if (legacy) {
        const parsed = JSON.parse(legacy);
        if (Array.isArray(parsed)) {
          const migrated = parsed.map((i) => ({ ...i, key: cartKeyFor(i) }));
          raw = JSON.stringify(migrated);
          localStorage.setItem(KEY, raw);
        }
      }
    }
    raw = raw || "[]";
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      const parsed = JSON.parse(raw);
      cachedItems = Array.isArray(parsed)
        ? parsed.map((i) => ({ ...i, key: i.key || cartKeyFor(i) }))
        : [];
    }
  } catch {
    cachedItems = [];
  }
  return cachedItems;
}

const EMPTY = [];
const getServerSnapshot = () => EMPTY;

function writeItems(updater) {
  const next = updater(getSnapshot());
  const raw = JSON.stringify(next);
  cachedRaw = raw;
  cachedItems = next;
  try {
    localStorage.setItem(KEY, raw);
  } catch {}
  emit();
}

const subscribeReady = () => () => {};

export function CartProvider({ children, shippingThreshold = FREE_SHIPPING_THRESHOLD, shippingFee = SHIPPING_FEE }) {
  const items = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const ready = useSyncExternalStore(subscribeReady, () => true, () => false);
  const [toast, setToast] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [shipCfg, setShipCfg] = useState({ threshold: shippingThreshold, fee: shippingFee });
  const [productOptions, setProductOptions] = useState({});
  const timer = useRef(null);

  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (ev) => {
      if (ev.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen]);

  const add = useCallback((product, quantity = 1) => {
    const entry = {
      id: product.id,
      slug: product.slug,
      name: product.name,
      price: product.price,
      image: product.image,
      stock: product.stock ?? 20,
      allowCod: Boolean(product.allowCod),
      variantLabel: product.variantLabel || null,
      customText: product.customText || "",
      customImage: product.customImage || "",
    };
    entry.key = cartKeyFor(entry);

    writeItems((prev) => {
      const existing = prev.find((i) => i.key === entry.key);
      const max = entry.stock ?? 20;
      if (existing) {
        return prev.map((i) =>
          i.key === entry.key
            ? { ...i, price: entry.price, stock: max, quantity: Math.min(i.quantity + quantity, max) }
            : i
        );
      }
      return [...prev, { ...entry, quantity: Math.min(quantity, max) }];
    });

    setToast({
      name: entry.variantLabel ? `${entry.name} (${entry.variantLabel})` : entry.name,
      image: entry.image,
    });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const update = useCallback((keyOrId, quantity) => {
    writeItems((prev) =>
      prev
        .map((i) =>
          i.key === keyOrId || i.id === keyOrId
            ? { ...i, quantity: Math.max(0, Math.min(quantity, i.stock ?? 20)) }
            : i
        )
        .filter((i) => i.quantity > 0)
    );
  }, []);

  const remove = useCallback((keyOrId) => {
    writeItems((prev) => prev.filter((i) => i.key !== keyOrId && i.id !== keyOrId));
  }, []);

  const replaceAll = useCallback((nextItems) => {
    writeItems(() => nextItems.map((i) => ({ ...i, key: i.key || cartKeyFor(i) })));
  }, []);

  const clear = useCallback(() => writeItems(() => []), []);

  const updateOption = useCallback((oldKey, { variantLabel, image, price, stock }) => {
    writeItems((prev) => {
      const target = prev.find((i) => i.key === oldKey);
      if (!target) return prev;
      const nextItem = {
        ...target,
        variantLabel: variantLabel ?? target.variantLabel,
        image: image || target.image,
        price: Number.isFinite(price) ? price : target.price,
        stock: Number.isFinite(stock) ? stock : target.stock,
      };
      nextItem.key = cartKeyFor(nextItem);
      const max = nextItem.stock ?? 20;
      nextItem.quantity = Math.min(nextItem.quantity, max);
      if (nextItem.key === oldKey) {
        return prev.map((i) => (i.key === oldKey ? nextItem : i));
      }
      const existing = prev.find((i) => i.key === nextItem.key);
      if (existing) {
        return prev
          .filter((i) => i.key !== oldKey)
          .map((i) =>
            i.key === nextItem.key
              ? { ...nextItem, quantity: Math.min(i.quantity + nextItem.quantity, max) }
              : i
          );
      }
      return prev.map((i) => (i.key === oldKey ? nextItem : i));
    });
  }, []);

  const syncWithServer = useCallback(async () => {
    const current = getSnapshot();
    if (current.length === 0) return { changed: false, removed: [], productOptions: {} };
    const { ok, data } = await fetchJson("/api/cart/sync", {
      method: "POST",
      body: JSON.stringify({ items: current }),
    });
    if (!ok || !data) return { changed: false, removed: [], productOptions: {} };
    if (data.shippingConfig) {
      setShipCfg({
        threshold: data.shippingConfig.freeShippingThreshold,
        fee: data.shippingConfig.shippingFee,
      });
    }
    if (data.productOptions) {
      setProductOptions(data.productOptions);
    }
    if (data.changed) {
      replaceAll(data.items || []);
    }
    return { changed: Boolean(data.changed), removed: data.removed || [], productOptions: data.productOptions || {} };
  }, [replaceAll]);

  const count = items.reduce((n, i) => n + i.quantity, 0);
  const subtotal = items.reduce((n, i) => n + i.price * i.quantity, 0);
  const shipping = shippingFor(subtotal, shipCfg.threshold, shipCfg.fee);
  const total = subtotal + shipping;

  const value = useMemo(
    () => ({
      items,
      ready,
      count,
      subtotal,
      shipping,
      shippingThreshold: shipCfg.threshold,
      shippingFee: shipCfg.fee,
      total,
      productOptions,
      drawerOpen,
      openDrawer,
      closeDrawer,
      add,
      update,
      updateOption,
      remove,
      clear,
      syncWithServer,
    }),
    [items, ready, count, subtotal, shipping, total, shipCfg, productOptions, drawerOpen, openDrawer, closeDrawer, add, update, updateOption, remove, clear, syncWithServer]
  );

  const freeRemaining = Math.max(0, shipCfg.threshold - subtotal);
  const freePct = shipCfg.threshold > 0 ? Math.min(100, Math.round((subtotal / shipCfg.threshold) * 100)) : 100;

  return (
    <CartContext.Provider value={value}>
      {children}

      {toast && !drawerOpen && (
        <div className="toast" role="status" aria-live="polite">
          <img src={optimizeImageUrl(toast.image, 120)} alt="" decoding="async" />
          <span>
            Added <strong>{toast.name}</strong>
            <button
              type="button"
              className="text-btn"
              id="toast-view-cart"
              style={{ color: "var(--brass-light)", marginLeft: "0.45rem" }}
              onClick={() => {
                setToast(null);
                setDrawerOpen(true);
              }}
            >
              View Cart &amp; Checkout →
            </button>
          </span>
        </div>
      )}

      {drawerOpen && (
        <div className="drawer-backdrop" role="dialog" aria-modal="true" aria-label="Shopping cart" onClick={closeDrawer}>
          <aside className="cart-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="cart-drawer-head">
              <strong>Your Cart ({count})</strong>
              <button type="button" className="icon-btn" onClick={closeDrawer} aria-label="Close cart">
                ✕
              </button>
            </div>

            {shipCfg.threshold > 0 && items.length > 0 && (
              <div className="ship-meter">
                <div style={{ fontSize: "0.82rem", marginBottom: "0.35rem" }}>
                  {freeRemaining === 0 ? (
                    <strong style={{ color: "var(--success)" }}>🎉 FREE nationwide delivery unlocked!</strong>
                  ) : (
                    <>Add <strong>{formatPKR(freeRemaining)}</strong> more for <strong>FREE delivery</strong></>
                  )}
                </div>
                <div className="ship-meter-bar">
                  <div style={{ width: `${freePct}%` }} />
                </div>
              </div>
            )}

            <div className="cart-drawer-body">
              {items.length === 0 ? (
                <div style={{ textAlign: "center", padding: "3rem 1rem" }}>
                  <p className="muted">Your cart is empty.</p>
                  <Link href="/shop" className="btn btn-sm" onClick={closeDrawer}>
                    Explore designs
                  </Link>
                </div>
              ) : (
                items.map((it) => (
                  <div className="mini-line" key={it.key} style={{ paddingBottom: "0.75rem", borderBottom: "1px solid var(--line)" }}>
                    <div className="thumb">
                      <img src={optimizeImageUrl(it.image, 160)} alt="" loading="lazy" decoding="async" />
                    </div>
                    <div style={{ flex: 1 }}>
                      <Link href={`/product/${it.slug}`} onClick={closeDrawer} style={{ fontWeight: 600, fontSize: "0.9rem" }}>
                        {it.name}
                      </Link>
                      {it.variantLabel && <div className="muted" style={{ fontSize: "0.78rem" }}>{it.variantLabel}</div>}
                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginTop: "0.35rem" }}>
                        <div className="qty" style={{ transform: "scale(0.86)", transformOrigin: "left" }}>
                          <button type="button" onClick={() => update(it.key, it.quantity - 1)} aria-label="Decrease">−</button>
                          <span>{it.quantity}</span>
                          <button type="button" onClick={() => update(it.key, it.quantity + 1)} aria-label="Increase">+</button>
                        </div>
                        <button type="button" className="text-btn" style={{ fontSize: "0.78rem" }} onClick={() => remove(it.key)}>
                          Remove
                        </button>
                      </div>
                    </div>
                    <strong className="price" style={{ fontSize: "0.9rem" }}>
                      {formatPKR(it.price * it.quantity)}
                    </strong>
                  </div>
                ))
              )}
            </div>

            {items.length > 0 && (
              <div className="cart-drawer-foot">
                <div className="summary-row">
                  <span>Subtotal</span>
                  <span>{formatPKR(subtotal)}</span>
                </div>
                <div className="summary-row">
                  <span>Delivery</span>
                  <span>{shipping === 0 ? "Free" : formatPKR(shipping)}</span>
                </div>
                <div className="summary-row summary-total" style={{ marginBottom: "0.85rem" }}>
                  <span>Total</span>
                  <span>{formatPKR(total)}</span>
                </div>
                <Link href="/checkout" className="btn btn-brass btn-block" onClick={closeDrawer}>
                  Proceed to Checkout · {formatPKR(total)}
                </Link>
                <Link href="/cart" className="btn btn-ghost btn-block btn-sm" style={{ marginTop: "0.5rem" }} onClick={closeDrawer}>
                  Open full cart page
                </Link>
              </div>
            )}
          </aside>
        </div>
      )}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}

"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { FREE_SHIPPING_THRESHOLD, SHIPPING_FEE, shippingFor } from "@/lib/store";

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
  const [shipCfg, setShipCfg] = useState({ threshold: shippingThreshold, fee: shippingFee });
  const timer = useRef(null);

  const add = useCallback((product, quantity = 1) => {
    const entry = {
      id: product.id,
      slug: product.slug,
      name: product.name,
      price: product.price,
      image: product.image,
      stock: product.stock ?? 20,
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
    timer.current = setTimeout(() => setToast(null), 2800);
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

  const syncWithServer = useCallback(async () => {
    const current = getSnapshot();
    if (current.length === 0) return { changed: false, removed: [] };
    try {
      const res = await fetch("/api/cart/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: current }),
      });
      if (!res.ok) return { changed: false, removed: [] };
      const data = await res.json();
      if (data.shippingConfig) {
        setShipCfg({
          threshold: data.shippingConfig.freeShippingThreshold,
          fee: data.shippingConfig.shippingFee,
        });
      }
      if (data.changed) {
        replaceAll(data.items || []);
      }
      return { changed: Boolean(data.changed), removed: data.removed || [] };
    } catch {
      return { changed: false, removed: [] };
    }
  }, [replaceAll]);

  const value = useMemo(() => {
    const count = items.reduce((n, i) => n + i.quantity, 0);
    const subtotal = items.reduce((n, i) => n + i.price * i.quantity, 0);
    const shipping = shippingFor(subtotal, shipCfg.threshold, shipCfg.fee);
    return {
      items,
      ready,
      count,
      subtotal,
      shipping,
      shippingThreshold: shipCfg.threshold,
      shippingFee: shipCfg.fee,
      total: subtotal + shipping,
      add,
      update,
      remove,
      clear,
      syncWithServer,
    };
  }, [items, ready, shipCfg, add, update, remove, clear, syncWithServer]);

  return (
    <CartContext.Provider value={value}>
      {children}
      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <img src={toast.image} alt="" />
          <span>
            Added <strong>{toast.name}</strong>
            <Link href="/cart" id="toast-view-cart">
              View cart →
            </Link>
          </span>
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

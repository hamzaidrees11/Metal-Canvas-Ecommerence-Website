"use client";

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from "react";

const WishlistContext = createContext(null);
const KEY = "mc_wishlist_v1";
const listeners = new Set();
let cachedRaw = null;
let cachedItems = [];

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
    const raw = localStorage.getItem(KEY) || "[]";
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      const parsed = JSON.parse(raw);
      cachedItems = Array.isArray(parsed) ? parsed : [];
    }
  } catch {
    cachedItems = [];
  }
  return cachedItems;
}

const EMPTY = [];
const getServerSnapshot = () => EMPTY;
const subscribeReady = () => () => {};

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

export function WishlistProvider({ children }) {
  const items = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const ready = useSyncExternalStore(subscribeReady, () => true, () => false);

  const toggle = useCallback((product) => {
    writeItems((prev) => {
      if (prev.some((i) => i.id === product.id)) {
        return prev.filter((i) => i.id !== product.id);
      }
      const { id, slug, name, price, comparePrice, image, stock, allowCod } = product;
      return [
        { id, slug, name, price, comparePrice: comparePrice || null, image, stock: stock ?? 10, allowCod: Boolean(allowCod) },
        ...prev,
      ];
    });
  }, []);

  const remove = useCallback((id) => {
    writeItems((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const has = useCallback((id) => items.some((i) => i.id === id), [items]);

  const value = useMemo(
    () => ({ items, ready, count: items.length, toggle, remove, has }),
    [items, ready, toggle, remove, has]
  );

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error("useWishlist must be used inside <WishlistProvider>");
  return ctx;
}

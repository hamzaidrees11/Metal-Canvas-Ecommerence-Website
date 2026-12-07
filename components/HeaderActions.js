"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCart } from "./CartProvider";
import { useWishlist } from "./WishlistProvider";
import { BagIcon, CloseIcon, HeartIcon, MenuIcon } from "./Icons";

export default function HeaderActions({ user, nav, secondaryNav = [] }) {
  const { count, ready, openDrawer } = useCart();
  const { count: wishCount, ready: wishReady } = useWishlist();
  const pathname = usePathname();
  const router = useRouter();
  const [openPath, setOpenPath] = useState(null);
  const open = openPath === pathname;

  function closeMenu() {
    setOpenPath(null);
  }

  function toggleMenu() {
    setOpenPath((prev) => (prev === pathname ? null : pathname));
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (ev) => {
      if (ev.key === "Escape") closeMenu();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function logout() {
    closeMenu();
    try {
      await fetch("/api/auth/logout", { method: "POST", cache: "no-store" });
    } catch {}
    router.replace("/login");
    router.refresh();
  }

  const initials = user?.name
    ?.split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <>
      <div className="header-actions">
        {user?.role === "ADMIN" && (
          <Link href="/admin" className="btn btn-ghost btn-sm hide-mobile" id="nav-admin">
            Admin
          </Link>
        )}
        {user ? (
          <Link href="/account" className="user-chip hide-mobile" id="nav-account">
            <span className="avatar">{initials}</span>
            {user.name.split(" ")[0]}
          </Link>
        ) : (
          <Link href="/login" className="btn btn-ghost btn-sm hide-mobile" id="nav-login">
            Log in
          </Link>
        )}
        <Link
          href="/wishlist"
          className="icon-btn"
          id="nav-wishlist"
          aria-label={`Wishlist, ${wishReady ? wishCount : 0} items`}
          title="Wishlist"
        >
          <HeartIcon />
          {wishReady && wishCount > 0 && (
            <span className="cart-count" key={wishCount}>
              {wishCount}
            </span>
          )}
        </Link>
        <button type="button" className="icon-btn" id="nav-cart" onClick={openDrawer} aria-label={`Cart, ${count} items`}>
          <BagIcon />
          {ready && count > 0 && (
            <span className="cart-count" key={count}>
              {count}
            </span>
          )}
        </button>
        <button
          type="button"
          className="icon-btn menu-toggle"
          id="nav-menu-toggle"
          aria-label={open ? "Close menu" : "Menu"}
          aria-expanded={open}
          onClick={toggleMenu}
        >
          {open ? <CloseIcon /> : <MenuIcon />}
        </button>
      </div>
      {open && (
        <nav className="mobile-nav" aria-label="Mobile" style={{ position: "absolute", top: "100%", left: 0, right: 0 }}>
          {pathname !== "/" && (
            <div className="mobile-nav-group">
              <Link href="/" className="mobile-nav-link" onClick={closeMenu}>
                Home
              </Link>
              {nav
                .filter((n) => n.href !== pathname)
                .map((n) => (
                  <Link key={n.label} href={n.href} className="mobile-nav-link" onClick={closeMenu}>
                    {n.label}
                  </Link>
                ))}
            </div>
          )}

          <div className="mobile-nav-section" style={pathname === "/" ? { paddingTop: 0 } : undefined}>
            <span className="mobile-nav-section-label">Menu</span>
            {secondaryNav
              .filter((s) => s.href !== pathname)
              .map((s) => (
                <Link key={s.href} href={s.href} className="mobile-nav-secondary-link" onClick={closeMenu}>
                  {s.label}
                </Link>
              ))}
            {pathname !== "/faq" && (
              <Link href="/faq" className="mobile-nav-secondary-link" onClick={closeMenu}>
                FAQs
              </Link>
            )}
          </div>

          <div className="mobile-nav-section">
            <span className="mobile-nav-section-label">Account</span>
            {user ? (
              <>
                <Link href="/account" className="mobile-nav-secondary-link" onClick={closeMenu}>
                  My account
                </Link>
                {user.role === "ADMIN" && (
                  <Link href="/admin" className="mobile-nav-secondary-link" onClick={closeMenu}>
                    Admin panel
                  </Link>
                )}
                <button type="button" className="text-btn mobile-nav-logout" onClick={logout}>
                  Log out
                </button>
              </>
            ) : (
              <Link href="/login" className="mobile-nav-secondary-link" onClick={closeMenu}>
                Log in / Sign up
              </Link>
            )}
          </div>
        </nav>
      )}
    </>
  );
}

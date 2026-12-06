"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCart } from "./CartProvider";
import { useWishlist } from "./WishlistProvider";
import { BagIcon, CloseIcon, HeartIcon, MenuIcon, UserIcon } from "./Icons";

export default function HeaderActions({ user, nav, secondaryNav = [] }) {
  const { count, ready, openDrawer } = useCart();
  const { count: wishCount, ready: wishReady } = useWishlist();
  const pathname = usePathname();
  const router = useRouter();
  const [openPath, setOpenPath] = useState(null);
  const open = openPath === pathname;

  async function logout() {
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
          <Link href="/login" className="icon-btn hide-mobile" id="nav-login" aria-label="Log in">
            <UserIcon />
          </Link>
        )}
        <Link href="/wishlist" className="icon-btn" id="nav-wishlist" aria-label={`Wishlist, ${wishCount} items`}>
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
          className="icon-btn menu-toggle"
          id="nav-menu-toggle"
          aria-label="Menu"
          aria-expanded={open}
          onClick={() => setOpenPath((p) => (p === pathname ? null : pathname))}
        >
          {open ? <CloseIcon /> : <MenuIcon />}
        </button>
      </div>
      {open && (
        <nav className="mobile-nav" aria-label="Mobile" style={{ position: "absolute", top: "100%", left: 0, right: 0 }}>
          {nav.map((n) => (
            <div key={n.label} style={{ display: "grid", gap: "0.25rem" }}>
              <Link href={n.href} style={{ fontWeight: 700 }}>
                {n.label}
              </Link>
              {n.children?.length > 0 && (
                <div style={{ display: "grid", gap: "0.15rem", paddingLeft: "0.9rem", borderLeft: "2px solid var(--line)" }}>
                  {n.children.map((sub) => (
                    <Link
                      key={`${sub.href}-${sub.label}`}
                      href={sub.href}
                      style={{
                        fontSize: sub.isGroupHeader ? "0.92rem" : "0.86rem",
                        fontWeight: sub.isGroupHeader || sub.highlight ? 700 : 400,
                        padding: "0.22rem 0",
                        paddingLeft: sub.isSubItem ? "0.65rem" : 0,
                      }}
                    >
                      {sub.label}
                      {typeof sub.count === "number" ? ` (${sub.count})` : ""}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ))}
          {secondaryNav.length > 0 && (
            <div style={{ borderTop: "1px solid var(--line)", paddingTop: "0.55rem", marginTop: "0.35rem", display: "grid", gap: "0.25rem" }}>
              {secondaryNav.map((s) => (
                <Link key={s.href} href={s.href}>
                  {s.label}
                </Link>
              ))}
            </div>
          )}
          <Link href="/wishlist">Wishlist ({wishCount})</Link>
          <Link href="/faq">FAQs</Link>
          {user ? (
            <>
              <Link href="/account">My account</Link>
              {user.role === "ADMIN" && <Link href="/admin">Admin panel</Link>}
              <button className="text-btn" style={{ justifySelf: "start", marginTop: "0.75rem" }} onClick={logout}>
                Log out
              </button>
            </>
          ) : (
            <Link href="/login">Log in / Sign up</Link>
          )}
        </nav>
      )}
    </>
  );
}

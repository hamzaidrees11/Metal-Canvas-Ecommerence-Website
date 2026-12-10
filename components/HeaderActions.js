"use client";

import Link from "next/link";
import { useCart } from "./CartProvider";
import { useWishlist } from "./WishlistProvider";
import { BagIcon, HeartIcon } from "./Icons";

export default function HeaderActions({ user }) {
  const { count, ready, openDrawer } = useCart();
  const { count: wishCount, ready: wishReady } = useWishlist();

  const initials = user?.name
    ?.split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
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
        <>
          <Link href="/login" className="btn btn-ghost btn-sm hide-mobile" id="nav-login">
            Login
          </Link>
          <Link href="/register" className="btn btn-brass btn-sm hide-mobile" id="nav-register">
            Register
          </Link>
        </>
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
      <button
        type="button"
        className="icon-btn"
        id="nav-cart"
        onClick={openDrawer}
        aria-label={`Cart, ${count} items`}
        title="Cart"
      >
        <BagIcon />
        {ready && count > 0 && (
          <span className="cart-count" key={count}>
            {count}
          </span>
        )}
      </button>
    </div>
  );
}

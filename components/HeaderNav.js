"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function HeaderNav({ items = [], mobile = false, user = null }) {
  const pathname = usePathname();

  function isActive(href) {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  if (mobile) {
    return (
      <nav className="mobile-top-tabs" aria-label="Quick navigation">
        <div className="container mobile-top-tabs-inner">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`mobile-top-tab ${isActive(item.href) ? "active" : ""}`}
            >
              {item.label}
            </Link>
          ))}
          {user ? (
            <>
              <Link
                href="/account"
                className={`mobile-top-tab ${isActive("/account") ? "active" : ""}`}
              >
                Account
              </Link>
              {user.role === "ADMIN" && (
                <Link
                  href="/admin"
                  className={`mobile-top-tab ${isActive("/admin") ? "active" : ""}`}
                >
                  Admin
                </Link>
              )}
            </>
          ) : (
            <>
              <Link
                href="/login"
                className={`mobile-top-tab ${isActive("/login") ? "active" : ""}`}
              >
                Login
              </Link>
              <Link
                href="/register"
                className={`mobile-top-tab mobile-top-tab-accent ${isActive("/register") ? "active" : ""}`}
              >
                Register
              </Link>
            </>
          )}
        </div>
      </nav>
    );
  }

  return (
    <nav className="nav" aria-label="Main">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          id={`nav-${item.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
          className={isActive(item.href) ? "active" : undefined}
          aria-current={isActive(item.href) ? "page" : undefined}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

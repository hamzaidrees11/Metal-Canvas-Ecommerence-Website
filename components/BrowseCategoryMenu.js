"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CloseIcon, MenuIcon } from "./Icons";

export default function BrowseCategoryMenu({ categories = [], user = null }) {
  const pathname = usePathname();
  const router = useRouter();
  const [openPath, setOpenPath] = useState(null);
  const open = openPath === pathname;

  function closeDrawer() {
    setOpenPath(null);
  }

  function toggleDrawer() {
    setOpenPath((prev) => (prev === pathname ? null : pathname));
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (ev) => {
      if (ev.key === "Escape") closeDrawer();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function logout() {
    closeDrawer();
    try {
      await fetch("/api/auth/logout", { method: "POST", cache: "no-store" });
    } catch {}
    router.replace("/login");
    router.refresh();
  }

  const drawerNode =
    open && typeof document !== "undefined"
      ? createPortal(
          <div className="cat-drawer-root" role="dialog" aria-modal="true" aria-label="Browse by Category">
            <div className="cat-drawer-backdrop" onClick={closeDrawer} aria-hidden="true" />
            <aside className="cat-drawer-panel" id="browse-category-drawer">
              <div className="cat-drawer-head">
                <div>
                  <span className="eyebrow" style={{ fontSize: "0.66rem" }}>
                    Metal Canvas
                  </span>
                  <h2 style={{ margin: "0.15rem 0 0", fontSize: "1.15rem" }}>Browse by Category</h2>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={closeDrawer}
                  aria-label="Close Browse by Category"
                  id="cat-drawer-close"
                >
                  <CloseIcon />
                </button>
              </div>

              <div className="cat-drawer-body">
                <div className="cat-drawer-section">
                  <span className="cat-drawer-label">Shop Catalog</span>
                  <Link href="/shop" className="cat-drawer-link" onClick={closeDrawer}>
                    <span>All Products</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                  <Link href="/shop?availability=ready-made" className="cat-drawer-link" onClick={closeDrawer}>
                    <span>Ready-Made (In Stock)</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                  <Link
                    href="/custom-design"
                    className="cat-drawer-link cat-drawer-highlight"
                    onClick={closeDrawer}
                  >
                    <span>Custom Design Studio</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </div>

                {categories.length > 0 && (
                  <div className="cat-drawer-section">
                    <span className="cat-drawer-label">Active Categories</span>
                    {categories.map((cat) => (
                      <div key={cat.id || cat.slug} className="cat-drawer-group">
                        <Link
                          href={`/shop?category=${encodeURIComponent(cat.slug)}`}
                          className="cat-drawer-link"
                          onClick={closeDrawer}
                        >
                          <span>{cat.name}</span>
                          {cat.totalProducts > 0 && (
                            <span className="cat-drawer-count">{cat.totalProducts}</span>
                          )}
                        </Link>
                        {Array.isArray(cat.children) && cat.children.length > 0 && (
                          <div className="cat-drawer-sublist">
                            {cat.children.map((ch) => (
                              <Link
                                key={ch.id || ch.slug}
                                href={`/shop?category=${encodeURIComponent(ch.slug)}`}
                                className="cat-drawer-sublink"
                                onClick={closeDrawer}
                              >
                                <span>{ch.name}</span>
                                {ch.count > 0 && <span className="cat-drawer-count">{ch.count}</span>}
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="cat-drawer-section">
                  <span className="cat-drawer-label">Help &amp; Workshop</span>
                  <Link href="/track" className="cat-drawer-secondary" onClick={closeDrawer}>
                    Track Order
                  </Link>
                  <Link href="/about" className="cat-drawer-secondary" onClick={closeDrawer}>
                    About Workshop
                  </Link>
                  <Link href="/contact" className="cat-drawer-secondary" onClick={closeDrawer}>
                    Contact &amp; Support
                  </Link>
                  <Link href="/faq" className="cat-drawer-secondary" onClick={closeDrawer}>
                    FAQs
                  </Link>
                </div>

                <div className="cat-drawer-section">
                  <span className="cat-drawer-label">Account</span>
                  {user ? (
                    <>
                      <Link href="/account" className="cat-drawer-secondary" onClick={closeDrawer}>
                        My Account ({user.name.split(" ")[0]})
                      </Link>
                      {user.role === "ADMIN" && (
                        <Link href="/admin" className="cat-drawer-secondary" onClick={closeDrawer}>
                          Admin Panel
                        </Link>
                      )}
                      <button type="button" className="text-btn cat-drawer-logout" onClick={logout}>
                        Log out
                      </button>
                    </>
                  ) : (
                    <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.35rem" }}>
                      <Link href="/login" className="btn btn-ghost btn-sm" style={{ flex: 1 }} onClick={closeDrawer}>
                        Login
                      </Link>
                      <Link href="/register" className="btn btn-brass btn-sm" style={{ flex: 1 }} onClick={closeDrawer}>
                        Register
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            </aside>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        className="browse-cat-btn"
        id="nav-browse-category"
        aria-label="Browse by Category"
        aria-expanded={open}
        aria-controls="browse-category-drawer"
        onClick={toggleDrawer}
      >
        <MenuIcon size={20} />
        <span className="browse-cat-label">Browse by Category</span>
      </button>
      {drawerNode}
    </>
  );
}

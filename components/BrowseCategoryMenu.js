"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CloseIcon, MenuIcon } from "./Icons";

export default function BrowseCategoryMenu({ categories = [] }) {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const [openPath, setOpenPath] = useState(null);
  const open = !isHome && openPath === pathname;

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

  if (isHome) return null;

  // Filter out any base "All Products" category so it never duplicates the primary All Products link
  const customCategories = (Array.isArray(categories) ? categories : []).filter(
    (c) => c && c.slug !== "all-products" && String(c.name || "").trim().toLowerCase() !== "all products"
  );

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
                  <Link href="/shop" className="cat-drawer-link" id="cat-drawer-all-products" onClick={closeDrawer}>
                    <span>All Products</span>
                    <span aria-hidden="true">→</span>
                  </Link>

                  {customCategories.map((cat) => (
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

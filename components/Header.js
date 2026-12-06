import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import { getSiteContent } from "@/lib/site-content";
import { getCategoryTree } from "@/lib/catalog";
import BrandLogo from "./BrandLogo";
import HeaderActions from "./HeaderActions";

export default async function Header() {
  const [user, settings, content, { activeRoots }] = await Promise.all([
    getCurrentUser(),
    getStoreSettings(),
    getSiteContent(),
    getCategoryTree(),
  ]);

  // Dynamic Visibility Rule: only main categories with activeProductCount > 0 and sub-categories with count > 0
  const activeShopCategories = activeRoots.filter((r) => r.slug !== "custom-fabrication");

  const categoryMenuItems = [];
  for (const root of activeShopCategories) {
    categoryMenuItems.push({
      href: `/shop?category=${encodeURIComponent(root.slug)}`,
      label: root.name,
      count: root.totalProducts,
      isGroupHeader: true,
    });
    for (const ch of root.children || []) {
      categoryMenuItems.push({
        href: `/shop?category=${encodeURIComponent(ch.slug)}`,
        label: ch.name,
        count: ch._count?.products ?? 0,
        isSubItem: true,
      });
    }
  }
  categoryMenuItems.push({
    href: "/custom-design",
    label: "Custom Fabrication (Upload Design) →",
    highlight: true,
  });

  // Clean 4-item primary navigation bar: All Products, Ready-Made, Shop by Category, Custom Order
  const primaryNav = [
    { href: "/shop", label: "All Products", children: [] },
    { href: "/shop?availability=ready-made", label: "Ready-Made", children: [] },
    {
      href: "/shop",
      label: "Shop by Category",
      children: categoryMenuItems,
    },
    { href: "/custom-design", label: "Custom Order", children: [] },
  ];

  const mobileSecondaryNav = [
    { href: "/track", label: "Track Order" },
    { href: "/about", label: "About Workshop" },
    { href: "/contact", label: "Contact & Support" },
  ];

  return (
    <>
      {content.announcement?.show && content.announcement?.text && (
        <div className="announce">{content.announcement.text}</div>
      )}
      <header className="header">
        <div className="container header-inner">
          <Link href="/" className="logo" id="nav-logo" aria-label={`${settings.storeName} home`}>
            <BrandLogo brand={content.brand} storeName={settings.storeName} />
          </Link>
          <nav className="nav" aria-label="Main">
            {primaryNav.map((item) =>
              item.children.length > 0 ? (
                <div className="nav-dropdown" key={item.label}>
                  <Link href={item.href} className="nav-drop-trigger" id="nav-shop-by-category">
                    {item.label} <span className="nav-caret" aria-hidden="true">▾</span>
                  </Link>
                  <div className="nav-drop-menu nav-cat-mega" role="menu">
                    {item.children.map((sub) => (
                      <Link
                        key={`${sub.href}-${sub.label}`}
                        href={sub.href}
                        role="menuitem"
                        className={[
                          sub.highlight ? "nav-drop-highlight" : "",
                          sub.isGroupHeader ? "nav-drop-group" : "",
                          sub.isSubItem ? "nav-drop-sub" : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <span>{sub.label}</span>
                        {typeof sub.count === "number" && (
                          <span className="nav-drop-count">{sub.count}</span>
                        )}
                      </Link>
                    ))}
                  </div>
                </div>
              ) : (
                <Link
                  key={item.label}
                  href={item.href}
                  id={`nav-${item.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                >
                  {item.label}
                </Link>
              )
            )}
          </nav>
          <HeaderActions user={user} nav={primaryNav} secondaryNav={mobileSecondaryNav} />
        </div>
      </header>
    </>
  );
}

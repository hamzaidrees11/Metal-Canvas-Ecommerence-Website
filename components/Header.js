import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import { getSiteContent } from "@/lib/site-content";
import { getCategoryTree } from "@/lib/catalog";
import { LogoMark } from "./Icons";
import HeaderActions from "./HeaderActions";

export default async function Header() {
  const [user, settings, content, { roots }] = await Promise.all([
    getCurrentUser(),
    getStoreSettings(),
    getSiteContent(),
    getCategoryTree(),
  ]);

  const navGroups = roots.map((root) => {
    const isCustom = root.slug === "custom";
    const items = [
      ...(isCustom ? [{ href: "/custom-design", label: "Custom Design Studio (Upload Idea)", highlight: true }] : []),
      { href: `/shop?category=${root.slug}`, label: `All ${root.name}` },
      ...root.children.map((ch) => ({
        href: `/shop?category=${ch.slug}`,
        label: ch.name,
      })),
    ];
    return {
      href: isCustom ? "/custom-design" : `/shop?category=${root.slug}`,
      label: root.name,
      children: items,
    };
  });

  const flatNav = [
    ...navGroups,
    { href: "/track", label: "Track Order", children: [] },
    { href: "/about", label: "About", children: [] },
    { href: "/contact", label: "Contact", children: [] },
  ];

  return (
    <>
      {content.announcement?.show && content.announcement?.text && (
        <div className="announce">{content.announcement.text}</div>
      )}
      <header className="header">
        <div className="container header-inner">
          <Link href="/" className="logo" id="nav-logo" aria-label={`${settings.storeName} home`}>
            <span className="logo-mark">
              <LogoMark />
            </span>
            {settings.storeName}
          </Link>
          <nav className="nav" aria-label="Main">
            {flatNav.map((item) =>
              item.children.length > 0 ? (
                <div className="nav-dropdown" key={item.label}>
                  <Link href={item.href} className="nav-drop-trigger">
                    {item.label} <span className="nav-caret" aria-hidden="true">▾</span>
                  </Link>
                  <div className="nav-drop-menu" role="menu">
                    {item.children.map((sub) => (
                      <Link
                        key={sub.href}
                        href={sub.href}
                        role="menuitem"
                        className={sub.highlight ? "nav-drop-highlight" : ""}
                      >
                        {sub.label}
                      </Link>
                    ))}
                  </div>
                </div>
              ) : (
                <Link key={item.href} href={item.href}>
                  {item.label}
                </Link>
              )
            )}
          </nav>
          <HeaderActions user={user} nav={flatNav} />
        </div>
      </header>
    </>
  );
}

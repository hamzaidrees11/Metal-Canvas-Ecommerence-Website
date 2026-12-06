import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import { getSiteContent } from "@/lib/site-content";
import BrandLogo from "./BrandLogo";
import HeaderActions from "./HeaderActions";

export default async function Header() {
  const [user, settings, content] = await Promise.all([
    getCurrentUser(),
    getStoreSettings(),
    getSiteContent(),
  ]);

  // Clean, simple 3-item primary navigation: All Products, Ready-Made, Custom Order
  const primaryNav = [
    { href: "/shop", label: "All Products" },
    { href: "/shop?availability=ready-made", label: "Ready-Made" },
    { href: "/custom-design", label: "Custom Order" },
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
            {primaryNav.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                id={`nav-${item.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <HeaderActions user={user} nav={primaryNav} secondaryNav={mobileSecondaryNav} />
        </div>
      </header>
    </>
  );
}

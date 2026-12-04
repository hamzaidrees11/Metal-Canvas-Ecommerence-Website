import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import { formatPKR } from "@/lib/store";
import { LogoMark } from "./Icons";
import HeaderActions from "./HeaderActions";

export const NAV = [
  { href: "/shop", label: "Ready-Made" },
  { href: "/shop?category=decorative-shelves", label: "Shelves" },
  { href: "/shop?category=stands-decor", label: "Stands & Decor" },
  { href: "/shop?category=wall-sculptures", label: "Art Pieces" },
  { href: "/custom-design", label: "Custom Design" },
  { href: "/track", label: "Track Order" },
];

export default async function Header() {
  const [user, settings] = await Promise.all([getCurrentUser(), getStoreSettings()]);
  return (
    <>
      <div className="announce">
        Ready-made &amp; custom metal shelves, art pieces &amp; decor · Free delivery over{" "}
        <strong>{formatPKR(settings.freeShippingThreshold)}</strong> · Code: <strong>WELCOME10</strong>
      </div>
      <header className="header">
        <div className="container header-inner">
          <Link href="/" className="logo" id="nav-logo" aria-label={`${settings.storeName} home`}>
            <span className="logo-mark">
              <LogoMark />
            </span>
            {settings.storeName}
          </Link>
          <nav className="nav" aria-label="Main">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href}>
                {n.label}
              </Link>
            ))}
          </nav>
          <HeaderActions user={user} nav={NAV} />
        </div>
      </header>
    </>
  );
}

import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import { getSiteContent } from "@/lib/site-content";
import BrandLogo from "./BrandLogo";
import HeaderNav from "./HeaderNav";
import HeaderActions from "./HeaderActions";

export default async function Header() {
  const [user, settings, content] = await Promise.all([
    getCurrentUser(),
    getStoreSettings(),
    getSiteContent(),
  ]);

  const safeUser = user
    ? { id: user.id, name: user.name, email: user.email, role: user.role }
    : null;

  const primaryNav = [
    { href: "/", label: "Home" },
    { href: "/shop", label: "Shop" },
    { href: "/custom-design", label: "Custom Design" },
  ];

  return (
    <>
      {content.announcement?.show && content.announcement?.text && (
        <div className="announce">{content.announcement.text}</div>
      )}
      <header className="header">
        <div className="container header-inner">
          <div className="header-left">
            <Link href="/" className="logo" id="nav-logo" aria-label={`${settings.storeName} home`}>
              <BrandLogo brand={content.brand} storeName={settings.storeName} />
            </Link>
          </div>
          <HeaderNav items={primaryNav} />
          <HeaderActions user={safeUser} />
        </div>
        <HeaderNav items={primaryNav} mobile user={safeUser} />
      </header>
    </>
  );
}

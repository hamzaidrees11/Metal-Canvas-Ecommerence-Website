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

  const announceText = content.announcement?.show
    ? String(content.announcement?.text || "")
        .replace(/\s*\r?\n+\s*/g, " · ")
        .trim()
    : "";

  return (
    <>
      {announceText && (
        <div className="announce" role="region" aria-label="Store announcements">
          <div className="announce-viewport">
            <div className="announce-track">
              <div className="announce-group">
                {[0, 1, 2].map((idx) => (
                  <span
                    key={`a-${idx}`}
                    className={idx === 0 ? "announce-item" : "announce-item announce-dup"}
                    aria-hidden={idx > 0 || undefined}
                  >
                    <span>{announceText}</span>
                    <span className="announce-sep" aria-hidden="true">✦</span>
                  </span>
                ))}
              </div>
              <div className="announce-group announce-dup" aria-hidden="true">
                {[0, 1, 2].map((idx) => (
                  <span key={`b-${idx}`} className="announce-item">
                    <span>{announceText}</span>
                    <span className="announce-sep">✦</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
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

import Link from "next/link";
import { getStoreSettings } from "@/lib/settings";
import { getSiteContent } from "@/lib/site-content";
import BrandLogo from "./BrandLogo";

export default async function Footer() {
  const [settings, content] = await Promise.all([getStoreSettings(), getSiteContent()]);
  const socialLinks = [
    { label: "Google Business", href: content.social?.googleBusinessUrl },
    { label: "Facebook", href: content.social?.facebookUrl },
    { label: "Instagram", href: content.social?.instagramUrl },
    { label: "YouTube", href: content.social?.youtubeUrl },
    { label: "TikTok", href: content.social?.tiktokUrl },
    { label: "Pinterest", href: content.social?.pinterestUrl },
  ].filter((item) => typeof item.href === "string" && /^https?:\/\//i.test(item.href.trim()));

  const telHref = `tel:${String(settings.phone || "").replace(/[^\d+]/g, "")}`;

  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <Link href="/" className="logo">
              <BrandLogo brand={content.brand} storeName={settings.storeName} />
            </Link>
            <p style={{ marginTop: "0.9rem", maxWidth: "36ch" }}>{content.footer.description}</p>
            {socialLinks.length > 0 && (
              <div style={{ display: "flex", gap: "0.65rem", flexWrap: "wrap", marginTop: "0.85rem", fontSize: "0.84rem" }}>
                {socialLinks.map((item) => (
                  <a
                    key={item.label}
                    href={item.href.trim()}
                    target="_blank"
                    rel="noopener noreferrer me"
                    style={{ textDecoration: "underline", opacity: 0.9 }}
                  >
                    {item.label} ↗
                  </a>
                ))}
              </div>
            )}
          </div>
          <div>
            <h4>Workshop &amp; Contact</h4>
            <ul>
              <li>
                <strong>Workshop:</strong> {settings.city}
              </li>
              <li>
                <strong>Phone:</strong> <a href={telHref}>{settings.phone}</a>
              </li>
              <li>
                <strong>Email:</strong> <a href={`mailto:${settings.email}`}>{settings.email}</a>
              </li>
              <li>
                <Link href="/contact">Contact &amp; Support →</Link>
              </li>
              <li>
                <Link href="/track">Track Order →</Link>
              </li>
            </ul>
          </div>
          <div>
            <h4>Policies</h4>
            <ul>
              <li>
                <Link href="/policies/shipping">Shipping Policy</Link>
              </li>
              <li>
                <Link href="/policies/returns">Returns &amp; Warranty</Link>
              </li>
              <li>
                <Link href="/policies/privacy">Privacy Policy</Link>
              </li>
              <li>
                <Link href="/policies/terms">Terms &amp; Conditions</Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="footer-bottom">
          <span>
            © {new Date().getFullYear()} {settings.storeName}. {content.footer.copyrightNote}
          </span>
          <div className="pay-pills" aria-label="Payment methods">
            {settings.cardPaymentEnabled && <span>Credit / Debit Card</span>}
            <span>Cash on Delivery</span>
            <span>Bank Transfer</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

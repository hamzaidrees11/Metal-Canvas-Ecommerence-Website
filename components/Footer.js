import Link from "next/link";
import { getStoreSettings } from "@/lib/settings";
import { getSiteContent } from "@/lib/site-content";
import { getCategoryTree } from "@/lib/catalog";
import { LogoMark } from "./Icons";

export default async function Footer() {
  const [settings, content, { roots }] = await Promise.all([getStoreSettings(), getSiteContent(), getCategoryTree()]);
  const readyRoot = roots.find((r) => r.slug === "ready-made") || roots[0];
  const readyLinks = readyRoot?.children?.length ? readyRoot.children : roots;

  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <Link href="/" className="logo">
              <span className="logo-mark">
                <LogoMark />
              </span>
              {settings.storeName}
            </Link>
            <p style={{ marginTop: "1rem", maxWidth: "36ch" }}>{content.footer.description}</p>
          </div>
          <div>
            <h4>{readyRoot ? readyRoot.name : "Ready Made"}</h4>
            <ul>
              <li>
                <Link href={readyRoot ? `/shop?category=${readyRoot.slug}` : "/shop"}>All {readyRoot?.name || "Products"}</Link>
              </li>
              {readyLinks.slice(0, 7).map((c) => (
                <li key={c.id}>
                  <Link href={`/shop?category=${c.slug}`}>{c.name}</Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4>Custom &amp; Self-Service</h4>
            <ul>
              <li><Link href="/custom-design">Custom Design Studio</Link></li>
              <li><Link href="/shop?category=custom">Custom Catalog</Link></li>
              <li><Link href="/track">Track &amp; manage orders</Link></li>
              <li><Link href="/account">1-Click cards &amp; account</Link></li>
              <li><Link href="/about">About our workshop</Link></li>
              <li><Link href="/faq">FAQs</Link></li>
              <li><Link href="/policies/shipping">Shipping policy</Link></li>
              <li><Link href="/policies/returns">Returns &amp; warranty</Link></li>
              <li><Link href="/policies/privacy">Privacy policy</Link></li>
              <li><Link href="/policies/terms">Terms &amp; conditions</Link></li>
            </ul>
          </div>
          <div>
            <h4>Online Support</h4>
            <ul>
              <li>{settings.city}</li>
              <li>{settings.phone}</li>
              <li>
                <a href={`mailto:${settings.email}`}>{settings.email}</a>
              </li>
              <li>
                <Link href="/contact">Online support form →</Link>
              </li>
              <li>
                <Link href="/track">Track / approve quotes →</Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="footer-bottom">
          <span>
            © {new Date().getFullYear()} {settings.storeName}. {content.footer.copyrightNote}
          </span>
          <div className="pay-pills" aria-label="Payment methods">
            <span>1-Click Card</span>
            <span>Cash on Delivery</span>
            <span>Easypaisa</span>
            <span>Bank Transfer</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

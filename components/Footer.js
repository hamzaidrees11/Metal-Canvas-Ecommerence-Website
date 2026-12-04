import Link from "next/link";
import { getStoreSettings } from "@/lib/settings";
import { LogoMark } from "./Icons";

export default async function Footer() {
  const settings = await getStoreSettings();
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
            <p style={{ marginTop: "1rem", maxWidth: "36ch" }}>
              Handcrafted decorative metal shelves, sculptural art pieces, planter &amp; console stands, partitions, wall
              decor, and 100% custom metalwork made in our Lahore workshop.
            </p>
          </div>
          <div>
            <h4>Shop Ready-Made</h4>
            <ul>
              <li><Link href="/shop?category=decorative-shelves">Decorative Shelves</Link></li>
              <li><Link href="/shop?category=stands-decor">Stands &amp; Tabletop Decor</Link></li>
              <li><Link href="/shop?category=wall-sculptures">Art Pieces &amp; Sculptures</Link></li>
              <li><Link href="/shop?category=partitions-screens">Screens &amp; Partitions</Link></li>
              <li><Link href="/shop?category=islamic-art">Islamic Art &amp; Calligraphy</Link></li>
              <li><Link href="/shop?category=name-plates">Name Plates &amp; Signage</Link></li>
            </ul>
          </div>
          <div>
            <h4>Custom &amp; Help</h4>
            <ul>
              <li><Link href="/custom-design">Custom Design Studio</Link></li>
              <li><Link href="/track">Track my order</Link></li>
              <li><Link href="/about">About our workshop</Link></li>
              <li><Link href="/faq">FAQs</Link></li>
              <li><Link href="/policies/shipping">Shipping policy</Link></li>
              <li><Link href="/policies/returns">Returns &amp; warranty</Link></li>
              <li><Link href="/policies/privacy">Privacy policy</Link></li>
              <li><Link href="/policies/terms">Terms &amp; conditions</Link></li>
            </ul>
          </div>
          <div>
            <h4>Contact</h4>
            <ul>
              <li>{settings.city}</li>
              <li>
                <a href={`https://wa.me/${settings.whatsapp}`} target="_blank" rel="noreferrer">
                  WhatsApp {settings.phone}
                </a>
              </li>
              <li>
                <a href={`mailto:${settings.email}`}>{settings.email}</a>
              </li>
              <li>
                <Link href="/contact">General contact form →</Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} {settings.storeName}. All prices in Pakistani Rupees (PKR).</span>
          <div className="pay-pills" aria-label="Payment methods">
            <span>Cash on Delivery</span>
            <span>JazzCash</span>
            <span>Easypaisa</span>
            <span>Bank Transfer</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

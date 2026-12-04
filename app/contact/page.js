import { getStoreSettings } from "@/lib/settings";
import ContactForm from "./ContactForm";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Contact & Custom Quotes",
  description: "Request a custom metal art quote, house name plate design, or get help with your order.",
};

export default async function ContactPage() {
  const settings = await getStoreSettings();
  return (
    <div className="container">
      <header className="page-head">
        <span className="eyebrow">Workshop studio</span>
        <h1 style={{ marginTop: "0.5rem" }}>Contact &amp; custom orders</h1>
        <p className="lead">
          Want a bespoke Quranic verse, company logo, oversized sculpture, or custom name plate? Tell us your idea and get a free digital mockup &amp; quote.
        </p>
      </header>

      <div className="contact-grid">
        <ContactForm />

        <aside className="panel" style={{ display: "grid", gap: "1rem" }}>
          <h2 style={{ fontSize: "1.3rem", margin: 0 }}>Direct contact</h2>
          <div>
            <strong>Workshop</strong>
            <div className="muted">{settings.city}</div>
          </div>
          <div>
            <strong>Phone / WhatsApp</strong>
            <div>
              <a href={`https://wa.me/${settings.whatsapp}`} target="_blank" rel="noreferrer" className="link">
                {settings.phone}
              </a>
            </div>
          </div>
          <div>
            <strong>Email</strong>
            <div>
              <a href={`mailto:${settings.email}`} className="link">
                {settings.email}
              </a>
            </div>
          </div>
          <div>
            <strong>Working hours</strong>
            <div className="muted">Monday – Saturday · 10:00 AM to 7:00 PM PKT</div>
          </div>
          <a
            href={`https://wa.me/${settings.whatsapp}?text=${encodeURIComponent("Assalam-o-Alaikum, I would like a quote for custom metal wall art.")}`}
            target="_blank"
            rel="noreferrer"
            className="btn btn-brass btn-block"
          >
            Chat on WhatsApp
          </a>
        </aside>
      </div>
    </div>
  );
}

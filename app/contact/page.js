import Link from "next/link";
import { getStoreSettings } from "@/lib/settings";
import ContactForm from "./ContactForm";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Contact & Online Support",
  description: "Contact Metal Canvas online for order support, bulk corporate orders, or custom fabrication questions.",
  alternates: { canonical: "/contact" },
};

export default async function ContactPage() {
  const settings = await getStoreSettings();
  return (
    <div className="container">
      <header className="page-head">
        <span className="eyebrow">Online Workshop Support</span>
        <h1 style={{ marginTop: "0.5rem" }}>Contact &amp; support</h1>
        <p className="lead">
          Send your question right here and our team will reply directly to your email. For custom shelves, stands, or art briefs with photo uploads, use our Custom Design Studio.
        </p>
      </header>

      <div className="contact-grid">
        <ContactForm />

        <aside className="panel" style={{ display: "grid", gap: "1rem", alignContent: "start" }}>
          <h2 style={{ fontSize: "1.3rem", margin: 0 }}>Online Self-Service</h2>
          <div>
            <strong>Workshop</strong>
            <div className="muted">{settings.city}</div>
          </div>
          <div>
            <strong>Phone</strong>
            <div className="muted">{settings.phone}</div>
          </div>
          <div>
            <strong>Support Email</strong>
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
          <Link href="/custom-design" className="btn btn-brass btn-block">
            Open Custom Design Studio
          </Link>
          <Link href="/track" className="btn btn-ghost btn-block">
            Track Order / Approve Quote
          </Link>
        </aside>
      </div>
    </div>
  );
}

import Link from "next/link";
import { getStoreSettings } from "@/lib/settings";
import { formatPKR } from "@/lib/store";
import { buildBreadcrumbLd, buildFaqLd, getCanonicalBase } from "@/lib/seo";
import JsonLd from "@/components/JsonLd";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "FAQ — Metal Canvas Shelves, Custom Orders & Delivery Pakistan",
  description:
    "Official Metal Canvas (www.metalcanvas.me) FAQ: handcrafted metal shelves, custom metalwork orders, rust warranty, Credit/Debit Card, COD, Bank Transfer, and nationwide delivery across Pakistan.",
  alternates: { canonical: "/faq" },
};

export default async function FaqPage() {
  const settings = await getStoreSettings();
  const base = getCanonicalBase(process.env);
  const host = base.replace(/^https?:\/\//i, "");
  const faqs = [
    {
      q: "Is www.metalcanvas.me the official Metal Canvas store in Pakistan?",
      a: `Yes! ${settings.storeName} (${host}) is Pakistan's official handcrafted metalwork, metal shelves, home decor, furniture, and custom steel fabrication store (${settings.city}). We deliver ready-made and custom-made metal pieces nationwide across Pakistan.`,
    },
    {
      q: "Can I order a completely custom shelf, stand, partition, or art piece?",
      a: "Yes! Visit our Custom Order page (/custom-design), enter a title and description of what you want made (size, finish, quantity), and attach up to 3 reference photos or a reference link. We upload a free PKR quote and digital proof directly on the website and notify you by email within 24 hours. Custom fabrication starts after a mandatory 60% online advance, and the remaining 40% balance is paid once your piece is ready before dispatch.",
    },
    {
      q: "How much weight can your decorative steel & wood wall shelves hold?",
      a: "Our 16-gauge welded steel floating shelves are built for everyday decor — ceramics, books, framed art, and indoor plants — comfortably supporting 10–15 kg when mounted properly into brick or concrete walls using the heavy-duty anchors we include.",
    },
    {
      q: "How do I hang or install shelves, partitions, and metal art?",
      a: "Every wall piece and shelf arrives with concealed mounting hardware, anchors, and screws. Free-standing console stands, planter stands, and folding partitions arrive ready to place right out of the crate.",
    },
    {
      q: "Will the steel rust in humid cities like Karachi or outdoors?",
      a: "All indoor shelves, stands, and sculptures receive rust-inhibiting primer and oven-baked powder coating. Outdoor name plates and signage are cut from galvanised steel with weatherproof powder coat and backed by our 1-year finish warranty.",
    },
    {
      q: "How long does crafting and delivery take across Pakistan?",
      a: "Ready-made designs dispatch within 2–4 working days, and custom-designed pieces dispatch within 4–7 working days after proof approval & 60% advance confirmation. Nationwide delivery across Pakistan takes 2–5 working days with live courier tracking.",
    },
    {
      q: "What are the delivery charges and payment options?",
      a: `Standard nationwide shipping is ${formatPKR(settings.shippingFee)}, and orders above ${formatPKR(settings.freeShippingThreshold)} qualify for FREE delivery. We accept Credit/Debit Cards (Visa, Mastercard, PayPak), Cash on Delivery (COD), and Bank Transfer.`,
    },
  ];

  return (
    <div className="container">
      <JsonLd data={buildFaqLd(faqs)} />
      <JsonLd
        data={buildBreadcrumbLd(
          [
            { name: "Home", path: "/" },
            { name: "FAQs", path: "/faq" },
          ],
          base
        )}
      />
      <header className="page-head">
        <span className="eyebrow">Help centre</span>
        <h1 style={{ marginTop: "0.5rem" }}>Frequently asked questions</h1>
        <p className="lead">Everything about our decorative shelves, art pieces, custom fabrication, and delivery.</p>
      </header>

      <div className="faq-list">
        {faqs.map((item) => (
          <details className="faq-item" key={item.q}>
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </div>

      <div className="panel" style={{ maxWidth: 820, marginBottom: "3rem", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
        <div>
          <strong style={{ display: "block", fontSize: "1.1rem" }}>Have a custom design in mind?</strong>
          <span className="muted">Share your title, details, and reference photo or link for a free quote from our {settings.city} workshop.</span>
        </div>
        <Link href="/custom-design" className="btn btn-brass btn-sm">
          Open Custom Design Studio
        </Link>
      </div>
    </div>
  );
}

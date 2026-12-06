import { getStoreSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Returns, Exchanges & Warranty", alternates: { canonical: "/policies/returns" } };

export default async function ReturnsPolicyPage() {
  const settings = await getStoreSettings();
  return (
    <div className="container">
      <header className="page-head">
        <span className="eyebrow">Policies</span>
        <h1 style={{ marginTop: "0.5rem" }}>Returns, exchanges &amp; 1-year warranty</h1>
      </header>
      <div className="prose">
        <h2>Transit damage replacement (free)</h2>
        <p>
          Every piece is packed with reinforced foam corners. If your artwork arrives bent, scratched, or damaged in transit, submit a support message on our <a href="/contact" className="link">Contact page</a> or email {settings.email} with photos within <strong>48 hours</strong> of delivery. We will ship a replacement completely free of cost.
        </p>
        <h2>7-day return &amp; exchange window</h2>
        <ul>
          <li>Standard (non-custom) wall art may be returned or exchanged within <strong>7 days</strong> of delivery if unused and in original packaging.</li>
          <li>Custom-cut pieces (house name plates, bespoke names, logos, or custom photo metal prints) cannot be returned unless damaged or crafted differently from your approved proof.</li>
        </ul>
        <h2>1-year rust &amp; finish warranty</h2>
        <p>
          All powder-coated steel art and galvanised outdoor name plates include a 1-year warranty against finish peeling or rusting under normal display conditions.
        </p>
        <h2>Refund processing</h2>
        <p>
          Approved refunds are issued back to your original Card, Bank Account, or Easypaisa within 3–5 working days after the returned item reaches our Lahore studio.
        </p>
      </div>
    </div>
  );
}

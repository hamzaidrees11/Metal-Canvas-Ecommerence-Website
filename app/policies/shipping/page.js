import Link from "next/link";
import { getStoreSettings } from "@/lib/settings";
import { formatPKR } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Shipping & Delivery Policy", alternates: { canonical: "/policies/shipping" } };

export default async function ShippingPolicyPage() {
  const settings = await getStoreSettings();
  return (
    <div className="container">
      <header className="page-head">
        <span className="eyebrow">Policies</span>
        <h1 style={{ marginTop: "0.5rem" }}>Shipping &amp; delivery policy</h1>
      </header>
      <div className="prose">
        <h2>Delivery charges</h2>
        <ul>
          <li>Orders of <strong>{formatPKR(settings.freeShippingThreshold)}</strong> or more ship <strong>FREE</strong> anywhere in Pakistan.</li>
          <li>Orders below {formatPKR(settings.freeShippingThreshold)} carry a flat nationwide shipping fee of <strong>{formatPKR(settings.shippingFee)}</strong>.</li>
        </ul>
        <h2>Production &amp; dispatch timelines</h2>
        <ul>
          <li><strong>In-stock pieces:</strong> Dispatched within 2–3 working days from Lahore.</li>
          <li><strong>Custom name plates &amp; bespoke designs:</strong> Dispatched within 4–5 working days after you approve your online proof and payment.</li>
        </ul>
        <h2>Estimated transit time</h2>
        <ul>
          <li><strong>Lahore:</strong> 1–2 working days.</li>
          <li><strong>Major cities (Karachi, Islamabad, Rawalpindi, Faisalabad, Multan, Peshawar, Quetta):</strong> 2–4 working days via TCS, Leopards, PostEx, or Trax.</li>
          <li><strong>Remote areas:</strong> 4–6 working days.</li>
        </ul>
        <h2>Order tracking</h2>
        <p>
          Once dispatched, we update your order with your courier and tracking number. You can check status anytime on our{" "}
          <Link href="/track" className="link">Track Order</Link> page.
        </p>
      </div>
    </div>
  );
}

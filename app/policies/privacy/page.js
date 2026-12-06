import { getStoreSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Privacy Policy", alternates: { canonical: "/policies/privacy" } };

export default async function PrivacyPolicyPage() {
  const settings = await getStoreSettings();
  return (
    <div className="container">
      <header className="page-head">
        <span className="eyebrow">Policies</span>
        <h1 style={{ marginTop: "0.5rem" }}>Privacy policy</h1>
      </header>
      <div className="prose">
        <h2>Information we collect</h2>
        <p>
          When you place an order, create an account, or request a custom quote on {settings.storeName}, we collect only the details needed to craft and deliver your order: your name, phone number, email address, delivery address, payment reference (for manual wallet/bank transfers), and any custom text or artwork you upload.
        </p>
        <h2>How we use your data</h2>
        <ul>
          <li>To craft, verify payment for, and deliver your orders through Pakistani courier partners.</li>
          <li>To send automated order status emails, live courier tracking numbers, and online digital proofs for custom pieces.</li>
          <li>Saved payment cards are stored using PCI-safe masked tokens only (brand, last 4 digits, expiry) — full card numbers and CVV codes are never stored.</li>
          <li>We never sell or rent your phone number, email, or address to third-party marketers.</li>
        </ul>
        <h2>Cookies &amp; security</h2>
        <p>
          Passwords are encrypted using industry-standard bcrypt hashing, and account sessions use secure HTTP-only cookies. Your shopping cart and wishlist are stored locally in your browser.
        </p>
        <h2>Contact for data requests</h2>
        <p>
          To update or delete your account information, email us at{" "}
          <a href={`mailto:${settings.email}`} className="link">{settings.email}</a>.
        </p>
      </div>
    </div>
  );
}

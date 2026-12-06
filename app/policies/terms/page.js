import { getStoreSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Terms & Conditions", alternates: { canonical: "/policies/terms" } };

export default async function TermsPage() {
  const settings = await getStoreSettings();
  return (
    <div className="container">
      <header className="page-head">
        <span className="eyebrow">Policies</span>
        <h1 style={{ marginTop: "0.5rem" }}>Terms &amp; conditions</h1>
      </header>
      <div className="prose">
        <h2>Orders &amp; pricing</h2>
        <p>
          All prices on {settings.storeName} are listed in Pakistani Rupees (PKR). We reserve the right to cancel or adjust orders in the event of pricing errors, unverified wallet/bank transfers, or unreachable COD contact numbers.
        </p>
        <h2>Handcrafted tolerances</h2>
        <p>
          Because every piece is laser-cut and hand-finished in our Lahore workshop, subtle variations in brushed metallic grain or hand-rubbed patina make each piece unique.
        </p>
        <h2>Custom orders</h2>
        <p>
          Custom orders require online proof approval on the website before laser cutting begins. Please review spellings, numbers, and dimensions carefully before approving your proof.
        </p>
        <h2>Intellectual property</h2>
        <p>
          Customers uploading custom logos or photos confirm they hold the right to reproduce those designs. All original {settings.storeName} calligraphy layouts and photography remain our property.
        </p>
      </div>
    </div>
  );
}

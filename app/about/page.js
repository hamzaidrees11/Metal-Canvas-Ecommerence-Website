import Link from "next/link";
import { getStoreSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "About Our Workshop",
  description:
    "Learn how Metal Canvas crafts decorative shelves, sculptures, console & planter stands, jali partitions, and bespoke metalwork in Lahore, Pakistan.",
};

export default async function AboutPage() {
  const settings = await getStoreSettings();
  return (
    <div className="container">
      <header className="page-head">
        <span className="eyebrow">Our workshop</span>
        <h1 style={{ marginTop: "0.5rem" }}>More than wall art — full bespoke metalwork in Lahore</h1>
        <p className="lead">
          {settings.storeName} crafts decorative steel &amp; wood shelves, tabletop art pieces, minimalist stands,
          geometric partitions, wall sculptures, clocks, and one-of-a-kind custom fabrications.
        </p>
      </header>

      <div className="split" style={{ marginBottom: "3rem" }}>
        <div className="split-media">
          <img src="/images/custom_craft.jpg" alt="Metal Canvas artisan craft studio" />
        </div>
        <div className="prose" style={{ paddingBottom: 0 }}>
          <h2>Real steel, solid timber, real craftsmanship</h2>
          <p>
            Every shelf, art piece, stand, and partition is fabricated in our Lahore workshop from heavy-gauge mild or
            galvanised steel paired with kiln-dried walnut and oak where wood meets metal.
          </p>
          <p>
            After precision laser cutting and clean welding, our craftsmen hand-sand every joint, treat the steel with
            rust-inhibiting primer, and oven-bake powder coats or hand-rub brushed brass and antique copper finishes.
          </p>
          <h2>Ready-made designs or 100% custom</h2>
          <p>
            You can order directly from our ready-made collection or upload your own photo, sketch, and room dimensions
            in our Custom Design Studio — we send a digital proof on WhatsApp before crafting.
          </p>
          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginTop: "0.5rem" }}>
            <Link href="/shop" className="btn btn-sm">
              Shop ready-made designs
            </Link>
            <Link href="/custom-design" className="btn btn-brass btn-sm">
              Open Custom Design Studio
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

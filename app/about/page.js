import Link from "next/link";
import { getSiteContent } from "@/lib/site-content";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "About Our Workshop",
  description:
    "Learn how Metal Canvas crafts decorative shelves, sculptures, console & planter stands, jali partitions, and bespoke metalwork in Lahore, Pakistan.",
};

export default async function AboutPage() {
  const content = await getSiteContent();
  const a = content.aboutPage;

  return (
    <div className="container">
      <header className="page-head">
        <span className="eyebrow">{a.eyebrow}</span>
        <h1 style={{ marginTop: "0.5rem" }}>{a.heading}</h1>
        <p className="lead">{a.lead}</p>
      </header>

      <div className="split" style={{ marginBottom: "3rem" }}>
        <div className="split-media">
          <img src={a.image || "/images/custom_craft.jpg"} alt="Metal Canvas artisan craft studio" />
        </div>
        <div className="prose" style={{ paddingBottom: 0 }}>
          <h2>{a.section1Title}</h2>
          <p>{a.section1Body1}</p>
          <p>{a.section1Body2}</p>
          <h2>{a.section2Title}</h2>
          <p>{a.section2Body}</p>
          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginTop: "0.5rem" }}>
            <Link href="/shop?category=ready-made" className="btn btn-sm">
              Shop Ready Made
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

import { getCurrentUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import { buildBreadcrumbLd, buildCustomServiceLd, getCanonicalBase } from "@/lib/seo";
import CustomDesignForm from "./CustomDesignForm";
import JsonLd from "@/components/JsonLd";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Custom Design Studio — Bespoke Metal Shelves, Art Pieces & Partitions in Pakistan",
  description:
    "Order 100% custom-made decorative metal shelves, steel & walnut racks, sculptures, console stands, jali room partitions, Islamic wall art, or house name plates crafted to your exact dimensions in Lahore, Pakistan. Get a free digital proof & PKR quote online within 24 hours.",
  alternates: { canonical: "/custom-design" },
  openGraph: {
    title: "Custom Design Studio — Bespoke Metalwork in Pakistan",
    description:
      "Upload your photo, sketch, or room dimensions for custom decorative metal shelves, partitions, console stands, or signage. Free online digital proof & 1-click approval.",
    url: "/custom-design",
    images: [{ url: "/images/custom_craft.jpg", alt: "Metal Canvas Custom Fabrication Studio Lahore" }],
  },
};

export default async function CustomDesignPage({ searchParams }) {
  const sp = await searchParams;
  const initialType = typeof sp.type === "string" ? sp.type : "";
  const [user, settings] = await Promise.all([getCurrentUser(), getStoreSettings()]);
  const base = getCanonicalBase(process.env);

  return (
    <div className="container">
      <JsonLd data={buildCustomServiceLd({ settings, baseUrl: base })} />
      <JsonLd
        data={buildBreadcrumbLd(
          [
            { name: "Home", path: "/" },
            { name: "Custom Design Studio", path: "/custom-design" },
          ],
          base
        )}
      />
      <header className="page-head">
        <span className="eyebrow">Custom Design Studio</span>
        <h1 style={{ marginTop: "0.5rem" }}>You imagine it. We forge it in steel.</h1>
        <p className="lead">
          Beyond our ready-made collection, we custom-build decorative shelves, art pieces, console &amp; planter stands,
          jali partitions, signage, and bespoke metal decor to your exact size and finish.
        </p>
      </header>
      <CustomDesignForm
        user={user ? { name: user.name, email: user.email, phone: user.phone || "", city: user.city || "" } : null}
        settings={settings}
        initialType={initialType}
      />
    </div>
  );
}

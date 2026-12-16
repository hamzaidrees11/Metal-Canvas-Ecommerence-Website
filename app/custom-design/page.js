import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import { getCustomShowcaseItems } from "@/lib/custom-showcase";
import { buildBreadcrumbLd, buildCustomServiceLd, getCanonicalBase } from "@/lib/seo";
import CustomDesignForm from "./CustomDesignForm";
import CustomDesignOrderTracker from "@/components/CustomDesignOrderTracker";
import CustomShowcaseGallery from "@/components/CustomShowcaseGallery";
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
  const sp = (await searchParams) || {};
  const initialTitle =
    typeof sp.title === "string" ? sp.title : typeof sp.type === "string" ? sp.type : "";
  const initialTrackNo =
    typeof sp.track === "string" ? sp.track.trim() : typeof sp.orderNo === "string" ? sp.orderNo.trim() : "";
  const user = await getCurrentUser();
  if (!user) {
    const qs = new URLSearchParams();
    if (initialTitle) qs.set("title", initialTitle);
    if (initialTrackNo) qs.set("track", initialTrackNo);
    const nextPath = qs.toString() ? `/custom-design?${qs.toString()}` : "/custom-design";
    redirect(`/login?next=${encodeURIComponent(nextPath)}&reason=custom-design`);
  }
  const [settings, showcaseItems] = await Promise.all([
    getStoreSettings(),
    getCustomShowcaseItems({ publishedOnly: true }),
  ]);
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
        <h1 style={{ marginTop: "0.5rem" }}>Order a Custom Design</h1>
        <p className="lead">
          Complete all required design &amp; contact sections below (including at least 1 reference photo/sketch) so our
          workshop receives accurate specs and crafts your exact product.
        </p>
      </header>
      <CustomDesignOrderTracker
        initialOrderNo={initialTrackNo}
        defaultContact={user.phone || user.email || ""}
        settings={{
          bankNote: settings.bankNote,
          cardPaymentEnabled: settings.cardPaymentEnabled,
          storeName: settings.storeName,
          phone: settings.phone,
          email: settings.email,
          city: settings.city,
        }}
        loggedIn
      />
      <CustomDesignForm
        user={
          user
            ? {
                name: user.name,
                email: user.email,
                phone: user.phone || "",
                province: user.province || "",
                city: user.city || "",
              }
            : null
        }
        initialTitle={initialTitle}
      />
      <CustomShowcaseGallery items={showcaseItems} />
    </div>
  );
}

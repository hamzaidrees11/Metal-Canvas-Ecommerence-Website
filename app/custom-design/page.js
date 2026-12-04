import { getCurrentUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import CustomDesignForm from "./CustomDesignForm";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Custom Design Studio — Shelves, Art Pieces & Bespoke Metalwork",
  description:
    "Order custom-made decorative metal shelves, sculptures, console stands, room partitions, wall art, or signage crafted to your exact dimensions in Lahore, Pakistan.",
};

export default async function CustomDesignPage({ searchParams }) {
  const sp = await searchParams;
  const initialType = typeof sp.type === "string" ? sp.type : "";
  const [user, settings] = await Promise.all([getCurrentUser(), getStoreSettings()]);

  return (
    <div className="container">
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

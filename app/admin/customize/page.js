import { getSiteContent } from "@/lib/site-content";
import { getStoreSettings } from "@/lib/settings";
import AdminCustomizerClient from "@/components/AdminCustomizerClient";

export const dynamic = "force-dynamic";

export default async function AdminCustomizePage() {
  const [content, settings] = await Promise.all([getSiteContent(), getStoreSettings()]);
  return (
    <>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Visual Site Builder</span>
          <h1 style={{ marginTop: "0.25rem" }}>Customize website pages</h1>
        </div>
      </div>
      <AdminCustomizerClient initialContent={content} storeName={settings.storeName} />
    </>
  );
}

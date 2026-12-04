import { getStoreSettings } from "@/lib/settings";
import AdminSettingsForm from "@/components/AdminSettingsForm";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const settings = await getStoreSettings();
  return (
    <>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Configuration</span>
          <h1 style={{ marginTop: "0.25rem" }}>Store settings</h1>
        </div>
      </div>
      <AdminSettingsForm initial={settings} />
    </>
  );
}

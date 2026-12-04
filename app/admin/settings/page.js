import { getStoreSettings } from "@/lib/settings";
import { getSmtpStatus } from "@/lib/email";
import { getPaymentGatewayStatus } from "@/lib/card-charge";
import AdminSettingsForm from "@/components/AdminSettingsForm";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const settings = await getStoreSettings();
  const smtpStatus = getSmtpStatus(process.env);
  const paymentGateway = getPaymentGatewayStatus();

  return (
    <>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Configuration &amp; Automation</span>
          <h1 style={{ marginTop: "0.25rem" }}>Store settings &amp; Live Email diagnostics</h1>
        </div>
      </div>
      <AdminSettingsForm initial={settings} smtpStatus={smtpStatus} paymentGateway={paymentGateway} />
    </>
  );
}

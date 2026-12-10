import Link from "next/link";
import { getStoreSettings } from "@/lib/settings";
import { getSmtpStatus } from "@/lib/email";
import { getPaymentGatewayStatus } from "@/lib/card-charge";
import { getCloudinaryStatus } from "@/lib/upload-storage";
import { getCanonicalBase } from "@/lib/seo";
import { getIndexNowConfig } from "@/lib/indexnow";
import AdminSettingsForm from "@/components/AdminSettingsForm";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const settings = await getStoreSettings();
  const smtpStatus = getSmtpStatus(process.env);
  const paymentGateway = getPaymentGatewayStatus();
  const cloudinaryStatus = getCloudinaryStatus(process.env);
  const indexNow = getIndexNowConfig(process.env);
  const seoStatus = {
    baseUrl: getCanonicalBase(process.env),
    googleVerified: Boolean(
      settings.googleVerification || process.env.GOOGLE_SITE_VERIFICATION?.trim() || "WPfyzk_h3R-HBksakek8kJXzNirA9rOvKAGXZNFLQnc"
    ),
    bingVerified: Boolean(settings.bingVerification || process.env.BING_SITE_VERIFICATION?.trim()),
    indexNowKeyLocation: indexNow.keyLocation,
  };

  return (
    <>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Configuration &amp; Automation</span>
          <h1 style={{ marginTop: "0.25rem" }}>Store settings &amp; Live Service Diagnostics</h1>
        </div>
        <Link href="/admin/customize" className="btn btn-ghost btn-sm">
          Edit Website Logo &amp; Theme →
        </Link>
      </div>
      <AdminSettingsForm
        initial={settings}
        smtpStatus={smtpStatus}
        paymentGateway={paymentGateway}
        cloudinaryStatus={cloudinaryStatus}
        seoStatus={seoStatus}
      />
    </>
  );
}

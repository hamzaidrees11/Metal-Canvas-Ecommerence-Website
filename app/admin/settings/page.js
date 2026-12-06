import Link from "next/link";
import { getStoreSettings } from "@/lib/settings";
import { getSmtpStatus } from "@/lib/email";
import { getPaymentGatewayStatus } from "@/lib/card-charge";
import { getCloudinaryStatus } from "@/lib/upload-storage";
import { getCanonicalBase } from "@/lib/seo";
import AdminSettingsForm from "@/components/AdminSettingsForm";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const settings = await getStoreSettings();
  const smtpStatus = getSmtpStatus(process.env);
  const paymentGateway = getPaymentGatewayStatus();
  const cloudinaryStatus = getCloudinaryStatus(process.env);
  const seoStatus = {
    baseUrl: getCanonicalBase(process.env),
    googleVerified: true,
    bingVerified: Boolean(process.env.BING_SITE_VERIFICATION?.trim()),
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

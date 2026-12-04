import { requireAdmin } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import { getStoreSettings } from "@/lib/settings";
import { getSmtpStatus, sendTestEmail, verifySmtpConnection } from "@/lib/email";
import { getPaymentGatewayStatus } from "@/lib/card-charge";

// GET /api/admin/test-email -> inspect SMTP config & optionally verify live connection (?verify=1)
export async function GET(request) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const doVerify = request.nextUrl.searchParams.get("verify") === "1";
  const paymentGateway = getPaymentGatewayStatus();
  if (doVerify) {
    const verification = await verifySmtpConnection();
    return ok({ ...verification, paymentGateway });
  }
  return ok({ status: getSmtpStatus(process.env), paymentGateway });
}

// POST /api/admin/test-email -> send a real live test email via configured SMTP
export async function POST(request) {
  const admin = await requireAdmin();
  if (!admin) return fail("Admin access required.", 403);

  const body = await readJson(request);
  const settings = await getStoreSettings();
  const to = String(body.to || settings.email || admin.email || "").trim().toLowerCase();
  if (!to || !/^\S+@\S+\.\S+$/.test(to)) {
    return fail("Please enter a valid recipient email address.");
  }

  const verify = await verifySmtpConnection();
  if (!verify.ok) {
    return ok({ sent: false, ...verify }, 200);
  }

  const result = await sendTestEmail(to, settings);
  return ok({ ...result, to, status: verify.status });
}

import { requireAdmin } from "@/lib/auth";
import { ok, fail } from "@/lib/api";
import { getCloudinaryStatus, verifyCloudinaryConnection } from "@/lib/upload-storage";

// GET /api/admin/test-cloudinary -> inspect Cloudinary config & ping live API (?verify=1)
export async function GET(request) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  if (request.nextUrl.searchParams.get("verify") === "1") {
    const result = await verifyCloudinaryConnection();
    return ok(result);
  }
  return ok({ status: getCloudinaryStatus(process.env) });
}

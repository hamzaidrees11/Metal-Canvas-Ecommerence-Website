import { requireAdmin } from "@/lib/auth";
import { ok, fail } from "@/lib/api";
import { saveUploadedImage } from "@/lib/upload-storage";

// POST /api/upload (admin, multipart form with "file") -> { url }
export async function POST(request) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const res = await saveUploadedImage(file, { folder: "products", prefix: "prod", includeDetails: true });
  if (res.error) return fail(res.error);
  return ok({ url: res.url }, 201);
}

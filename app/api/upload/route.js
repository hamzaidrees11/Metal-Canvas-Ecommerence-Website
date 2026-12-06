import { requireAdmin } from "@/lib/auth";
import { ok, fail } from "@/lib/api";
import { saveUploadedMedia } from "@/lib/upload-storage";

// POST /api/upload (admin, multipart form with "file") -> { url, mediaType }
// Accepts product/CMS images (JPG, PNG, WebP up to 5 MB) and product videos (MP4, WebM, MOV up to 25 MB).
export async function POST(request) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const res = await saveUploadedMedia(file, {
    folder: "products",
    prefix: "prod",
    includeDetails: true,
    allowVideo: true,
  });
  if (res.error) return fail(res.error);
  return ok({ url: res.url, mediaType: res.mediaType || "image" }, 201);
}

import { ok, fail } from "@/lib/api";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { saveUploadedImage } from "@/lib/upload-storage";

// POST /api/upload/custom -> customer photo/logo upload for custom metal prints, shelves & name plates
export async function POST(request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`custom-upload:${ip}`, { limit: 10, windowMs: 15 * 60_000 });
  if (!rl.allowed) return fail(`Too many uploads. Please try again in ${rl.retryAfterSeconds}s.`, 429);

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const res = await saveUploadedImage(file, { folder: "custom", prefix: "custom" });
  if (res.error) return fail(res.error);
  return ok({ url: res.url }, 201);
}

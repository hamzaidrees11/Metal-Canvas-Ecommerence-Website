import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { requireAdmin } from "@/lib/auth";
import { ok, fail } from "@/lib/api";

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads");
const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

// POST /api/upload (admin, multipart form with "file") -> { url }
export async function POST(request) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string") return fail("No file received.");
  const ext = TYPES[file.type];
  if (!ext) return fail("Please upload a JPG, PNG or WebP image.");
  if (file.size > 5 * 1024 * 1024) return fail("Image must be under 5 MB.");

  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${ext}`;
  await writeFile(path.join(UPLOAD_DIR, name), Buffer.from(await file.arrayBuffer()));
  return ok({ url: `/api/uploads/${name}` }, 201);
}

import "server-only";
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { v2 as cloudinary } from "cloudinary";

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads");
const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_URL ||
      (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET)
  );
}

function configureCloudinary() {
  if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      secure: true,
    });
  } else {
    cloudinary.config({ secure: true });
  }
}

/**
 * Validates and saves an uploaded image.
 * Uses Cloudinary when CLOUDINARY_* env vars are set (required on Heroku's ephemeral disk),
 * and falls back to local uploads/ folder in development.
 */
export async function saveUploadedImage(file, { folder = "products", prefix = "img" } = {}) {
  if (!file || typeof file === "string") return { error: "No file received." };
  const ext = TYPES[file.type];
  if (!ext) return { error: "Please upload a JPG, PNG or WebP image." };
  if (file.size > 5 * 1024 * 1024) return { error: "Image must be under 5 MB." };

  const buffer = Buffer.from(await file.arrayBuffer());

  if (isCloudinaryConfigured()) {
    configureCloudinary();
    const publicId = `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
    try {
      const result = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: `metal-canvas/${folder}`,
            public_id: publicId,
            resource_type: "image",
            overwrite: false,
          },
          (err, res) => (err ? reject(err) : resolve(res))
        );
        stream.end(buffer);
      });
      return { url: result.secure_url };
    } catch (err) {
      console.error("[Cloudinary upload error]", err?.message || err);
      return { error: "Image upload to cloud storage failed. Please try again." };
    }
  }

  // Local fallback (development)
  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${ext}`;
  await writeFile(path.join(UPLOAD_DIR, name), buffer);
  return { url: `/api/uploads/${name}` };
}

import "server-only";
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import { diagnoseCloudinaryError, getCloudinaryStatus, resolveCloudinaryConfig } from "./cloudinary-config";

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads");
const IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/pjpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const VIDEO_TYPES = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "video/x-m4v": "mp4",
};

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB

function configureCloudinary(cfg) {
  cloudinary.config({
    cloud_name: cfg.cloudName,
    api_key: cfg.apiKey,
    api_secret: cfg.apiSecret,
    secure: true,
  });
}

export { getCloudinaryStatus };

export async function verifyCloudinaryConnection() {
  const cfg = resolveCloudinaryConfig(process.env);
  const status = getCloudinaryStatus(process.env);
  if (!cfg.configured) {
    return {
      ok: false,
      status,
      error: `Cloudinary is not configured (${cfg.missingVars.join(", ")} missing).`,
      hint: "Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET (or CLOUDINARY_URL) in Heroku Config Vars.",
    };
  }
  if (cfg.hasPlaceholders) {
    return {
      ok: false,
      status,
      error: "Cloudinary credentials contain placeholder text (e.g. <your_api_secret>).",
      hint: diagnoseCloudinaryError("", cfg),
    };
  }

  configureCloudinary(cfg);
  try {
    const res = await cloudinary.api.ping();
    return {
      ok: res?.status === "ok",
      status,
      message: `Connected to Cloudinary cloud "${cfg.cloudName}" successfully ✓`,
    };
  } catch (err) {
    const msg = err?.message || err?.error?.message || "Cloudinary ping failed.";
    return {
      ok: false,
      status,
      error: msg,
      hint: diagnoseCloudinaryError(err, cfg),
    };
  }
}

/**
 * Validates and saves an uploaded image (or video when allowVideo=true).
 * Uses Cloudinary when CLOUDINARY_* env vars are set (required on Heroku's ephemeral disk),
 * and falls back to local uploads/ folder in development.
 */
export async function saveUploadedMedia(
  file,
  { folder = "products", prefix = "img", includeDetails = false, allowVideo = false } = {}
) {
  if (!file || typeof file === "string") return { error: "No file received." };

  const mime = String(file.type || "").toLowerCase();
  const imgExt = IMAGE_TYPES[mime];
  const vidExt = allowVideo ? VIDEO_TYPES[mime] : null;
  const isVideo = Boolean(vidExt);
  const ext = imgExt || vidExt;

  if (!ext) {
    return {
      error: allowVideo
        ? "Please upload a JPG, PNG, WebP image or an MP4, WebM, MOV video."
        : "Please upload a JPG, PNG or WebP image.",
    };
  }

  const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (file.size > maxBytes) {
    return {
      error: isVideo ? "Video must be under 25 MB." : "Image must be under 5 MB.",
    };
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const cfg = resolveCloudinaryConfig(process.env);

  if (cfg.configured || process.env.CLOUDINARY_URL) {
    if (!cfg.configured || cfg.hasPlaceholders) {
      const hint = diagnoseCloudinaryError("Invalid credentials", cfg);
      return {
        error: includeDetails
          ? `Cloudinary config error: ${hint}`
          : "Media upload to cloud storage failed. Please check store cloud settings.",
      };
    }

    configureCloudinary(cfg);
    const publicId = `${isVideo ? "vid" : prefix}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
    try {
      const result = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: `metal-canvas/${folder}`,
            public_id: publicId,
            resource_type: isVideo ? "video" : "image",
            overwrite: false,
          },
          (err, res) => (err ? reject(err) : resolve(res))
        );
        stream.end(buffer);
      });
      return { url: result.secure_url, mediaType: isVideo ? "video" : "image" };
    } catch (err) {
      const msg = err?.message || err?.error?.message || "Upload rejected";
      console.error("[Cloudinary upload error]", msg);
      return {
        error: includeDetails
          ? `Cloud storage error: ${msg}. ${diagnoseCloudinaryError(err, cfg)}`
          : "Media upload to cloud storage failed. Please try again.",
      };
    }
  }

  // Local fallback (development)
  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${isVideo ? "vid" : prefix}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${ext}`;
  await writeFile(path.join(UPLOAD_DIR, name), buffer);
  return { url: `/api/uploads/${name}`, mediaType: isVideo ? "video" : "image" };
}

/** Backwards-compatible image-only upload helper (used by public custom-design uploads). */
export async function saveUploadedImage(file, opts = {}) {
  return saveUploadedMedia(file, { ...opts, allowVideo: false });
}

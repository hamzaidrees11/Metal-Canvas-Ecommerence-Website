// Pure Cloudinary configuration & diagnostics helper (safe to unit-test offline).

function cleanVal(v) {
  let s = String(v || "").trim();
  // Strip accidental surrounding quotes pasted into Heroku Config Vars
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

export function resolveCloudinaryConfig(env = process.env) {
  let cloudName = cleanVal(env.CLOUDINARY_CLOUD_NAME);
  let apiKey = cleanVal(env.CLOUDINARY_API_KEY);
  let apiSecret = cleanVal(env.CLOUDINARY_API_SECRET);
  let source = null;

  let rawUrl = cleanVal(env.CLOUDINARY_URL);
  // Common Cloudinary Dashboard copy-paste mistake: copying "CLOUDINARY_URL=cloudinary://..." into the value field!
  if (/^CLOUDINARY_URL\s*=/i.test(rawUrl)) {
    rawUrl = cleanVal(rawUrl.replace(/^CLOUDINARY_URL\s*=/i, ""));
  }

  if (cloudName && apiKey && apiSecret) {
    source = "CLOUDINARY_CLOUD_NAME / API_KEY / API_SECRET";
  } else if (rawUrl) {
    source = "CLOUDINARY_URL";
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === "cloudinary:") {
        cloudName = decodeURIComponent(parsed.hostname || "").trim();
        apiKey = decodeURIComponent(parsed.username || "").trim();
        apiSecret = decodeURIComponent(parsed.password || "").trim();
      }
    } catch {
      // Fallback regex if api_secret contains characters like # or ?
      const m = rawUrl.match(/^cloudinary:\/\/([^:@\s]+):([^@\s]+)@([^\s/?#]+)/i);
      if (m) {
        apiKey = decodeURIComponent(m[1]).trim();
        apiSecret = decodeURIComponent(m[2]).trim();
        cloudName = decodeURIComponent(m[3]).trim();
      }
    }
  }

  const hasPlaceholders = [cloudName, apiKey, apiSecret].some((v) => /<|>|your_|api_secret|api_key/i.test(v));
  const missingVars = [];
  if (!cloudName) missingVars.push("CLOUDINARY_CLOUD_NAME");
  if (!apiKey) missingVars.push("CLOUDINARY_API_KEY");
  if (!apiSecret) missingVars.push("CLOUDINARY_API_SECRET");

  return {
    configured: Boolean(cloudName && apiKey && apiSecret),
    cloudName,
    apiKey,
    apiSecret,
    source,
    hasPlaceholders,
    missingVars,
  };
}

export function maskSecret(value) {
  const s = String(value || "").trim();
  if (!s) return "";
  if (s.length <= 4) return "****";
  return `${s.slice(0, 3)}***${s.slice(-2)}`;
}

export function getCloudinaryStatus(env = process.env) {
  const cfg = resolveCloudinaryConfig(env);
  return {
    configured: cfg.configured,
    cloudName: cfg.cloudName || null,
    apiKeyMasked: maskSecret(cfg.apiKey),
    source: cfg.source,
    hasPlaceholders: cfg.hasPlaceholders,
    missingVars: cfg.missingVars,
  };
}

export function diagnoseCloudinaryError(err, cfg = {}) {
  const msg = String(err?.message || err?.error?.message || err || "");
  if (cfg.hasPlaceholders) {
    return "Your CLOUDINARY_URL still contains placeholder text like <your_api_secret>. Replace it with your real API Secret from Cloudinary Dashboard -> Settings -> API Keys.";
  }
  if (/Invalid cloud_name|cloud_name/i.test(msg)) {
    return `Cloud Name "${cfg.cloudName || ""}" was rejected by Cloudinary. Check CLOUDINARY_CLOUD_NAME (or the part after @ in CLOUDINARY_URL) in Heroku Config Vars.`;
  }
  if (/Invalid Signature/i.test(msg)) {
    return "API Secret does not match. Copy your exact API Secret from Cloudinary Dashboard -> Settings -> API Keys (no spaces or quotes) into CLOUDINARY_API_SECRET or CLOUDINARY_URL.";
  }
  if (/Unknown API key|Invalid api_key|401|Unauthorized/i.test(msg)) {
    return "API Key was rejected by Cloudinary. Check CLOUDINARY_API_KEY (or the number before : in CLOUDINARY_URL) in Heroku Config Vars.";
  }
  if (/disabled|suspended/i.test(msg)) {
    return "Your Cloudinary account appears disabled or unverified. Log in to cloudinary.com and verify your email address.";
  }
  return "Verify CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET (or CLOUDINARY_URL) in Heroku Config Vars.";
}

// Pure SMTP configuration & diagnostics helper (safe to unit-test offline).

export function resolveSiteUrl(env = process.env) {
  const raw = String(env.NEXT_PUBLIC_SITE_URL || env.SITE_URL || "").trim();
  if (raw) return raw.replace(/\/$/, "");
  return env.NODE_ENV === "production" ? "https://www.metalcanvas.me" : "http://localhost:3000";
}

export function resolveSmtpConfig(env = process.env) {
  const host = String(env.SMTP_HOST || env.MAIL_HOST || env.EMAIL_HOST || "").trim();
  const user = String(env.SMTP_USER || env.MAIL_USER || env.EMAIL_USER || "").trim();
  let pass = String(env.SMTP_PASS || env.MAIL_PASS || env.EMAIL_PASS || "").trim();
  const portRaw = String(env.SMTP_PORT || env.MAIL_PORT || env.EMAIL_PORT || "").trim();
  const port = Number(portRaw || 587);
  const secureRaw = String(env.SMTP_SECURE || env.MAIL_SECURE || "").trim().toLowerCase();
  const secure = secureRaw ? secureRaw === "true" || secureRaw === "1" : port === 465;
  const from = String(env.SMTP_FROM || env.MAIL_FROM || env.EMAIL_FROM || "").trim();

  // Common Gmail mistake: pasting 16-char App Password with spaces ("abcd efgh ijkl mnop")
  if (host.toLowerCase().includes("gmail") && /^[a-z0-9]{4}(?:\s+[a-z0-9]{4}){3}$/i.test(pass)) {
    pass = pass.replace(/\s+/g, "");
  }

  const missingVars = [];
  if (!host) missingVars.push("SMTP_HOST");
  if (!user) missingVars.push("SMTP_USER");
  if (!pass) missingVars.push("SMTP_PASS");

  return {
    configured: missingVars.length === 0,
    host,
    port: Number.isFinite(port) && port > 0 ? port : 587,
    secure,
    user,
    pass,
    from: from || (user ? `"Metal Canvas" <${user}>` : ""),
    missingVars,
    siteUrl: resolveSiteUrl(env),
  };
}

export function maskEmail(value) {
  const s = String(value || "").trim();
  if (!s) return "";
  const at = s.indexOf("@");
  if (at <= 2) return `***${s.slice(Math.max(0, at))}`;
  return `${s.slice(0, 2)}***${s.slice(at)}`;
}

export function getSmtpStatus(env = process.env) {
  const cfg = resolveSmtpConfig(env);
  return {
    configured: cfg.configured,
    host: cfg.host || null,
    port: cfg.port,
    secure: cfg.secure,
    userMasked: maskEmail(cfg.user),
    from: cfg.from || null,
    siteUrl: cfg.siteUrl,
    missingVars: cfg.missingVars,
  };
}

export function diagnoseSmtpError(err, cfg = {}) {
  const msg = String(err?.message || err || "");
  const code = String(err?.code || "");
  if (code === "EAUTH" || /535|Invalid login|Username and Password not accepted|BadCredentials/i.test(msg)) {
    return "Authentication failed. For Gmail, turn on 2-Step Verification and use a 16-character App Password (not your normal Gmail password) in SMTP_PASS.";
  }
  if (/wrong version number|SSL routines|TLS/i.test(msg)) {
    return `TLS mismatch for port ${cfg.port || 587}. Use SMTP_PORT=587 with SMTP_SECURE=false, OR SMTP_PORT=465 with SMTP_SECURE=true.`;
  }
  if (code === "ETIMEDOUT" || code === "ECONNECTION" || code === "ESOCKET" || /ENOTFOUND/i.test(msg)) {
    return "Could not connect to SMTP host. Double-check SMTP_HOST (e.g. smtp.gmail.com) and SMTP_PORT (587 or 465).";
  }
  return "Check your Heroku Config Vars (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM).";
}

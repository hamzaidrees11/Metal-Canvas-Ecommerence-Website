import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { ok, fail, readJson } from "@/lib/api";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getStoreSettings } from "@/lib/settings";
import { sendPasswordResetEmail } from "@/lib/email";

export async function POST(request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`forgot:${ip}`, { limit: 8, windowMs: 15 * 60_000 });
  if (!rl.allowed) return fail(`Too many reset requests. Please try again in ${rl.retryAfterSeconds}s.`, 429);

  const { email } = await readJson(request);
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail || !/^\S+@\S+\.\S+$/.test(cleanEmail)) return fail("Please enter a valid email address.");

  const user = await prisma.user.findUnique({ where: { email: cleanEmail } });
  let devResetUrl = null;

  if (user) {
    const token = crypto.randomBytes(24).toString("hex");
    const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    await prisma.user.update({
      where: { id: user.id },
      data: { resetToken: token, resetTokenExp: expires },
    });

    const base = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
    const resetUrl = `${base}/reset-password?token=${token}`;
    const settings = await getStoreSettings();
    const mailRes = await sendPasswordResetEmail(user, resetUrl, settings);
    if (mailRes.preview && process.env.NODE_ENV !== "production") {
      devResetUrl = resetUrl;
    }
  }

  return ok({
    message: "If an account with that email exists, a password reset link has been sent.",
    ...(devResetUrl ? { devResetUrl } : {}),
  });
}

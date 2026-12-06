import { prisma } from "@/lib/prisma";
import { ok, fail, readJson } from "@/lib/api";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getStoreSettings } from "@/lib/settings";
import { sendRegistrationOtpEmail } from "@/lib/email";
import {
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_MINUTES,
  OTP_TTL_MS,
  generateOtpCode,
  getResendCooldownSeconds,
  hashRegistrationOtp,
  resolveOtpSecret,
} from "@/lib/registration-otp-core";

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`register-resend:${ip}`, { limit: 8, windowMs: 15 * 60_000 });
    if (!rl.allowed) {
      return fail(`Too many resend requests. Please try again in ${rl.retryAfterSeconds}s.`, 429);
    }

    const { email } = await readJson(request);
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail || !/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      return fail("Please enter a valid email address.");
    }

    const [existingUser, pending] = await Promise.all([
      prisma.user.findUnique({ where: { email: cleanEmail }, select: { id: true } }),
      prisma.pendingRegistration.findUnique({ where: { email: cleanEmail } }),
    ]);

    if (existingUser) {
      return fail("This email is already registered. Please log in.", 409);
    }
    if (!pending) {
      return fail("Registration session expired. Please fill out the registration form again.", 404);
    }

    const now = new Date();
    const waitSec = getResendCooldownSeconds(pending.lastSentAt, now);
    if (waitSec > 0) {
      return fail(`Please wait ${waitSec}s before requesting a new code.`, 429);
    }

    const code = generateOtpCode();
    const secret = resolveOtpSecret(process.env);
    const codeHash = hashRegistrationOtp(cleanEmail, code, secret);
    const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

    await prisma.pendingRegistration.update({
      where: { id: pending.id },
      data: {
        codeHash,
        attempts: 0,
        expiresAt,
        lastSentAt: now,
      },
    });

    const settings = await getStoreSettings();
    const mailResult = await sendRegistrationOtpEmail(
      { name: pending.name, email: cleanEmail, code, expiresMinutes: OTP_TTL_MINUTES },
      settings
    );

    const allowDevPreview = process.env.NODE_ENV !== "production" && mailResult?.preview === true;
    if (!mailResult?.sent && !allowDevPreview) {
      return fail("We could not resend the verification email right now. Please try again shortly.", 503);
    }

    return ok({
      resent: true,
      email: cleanEmail,
      expiresInMinutes: OTP_TTL_MINUTES,
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      message: `A fresh 6-digit verification code was sent to ${cleanEmail}.`,
    });
  } catch (err) {
    console.error("[register resend error]", err?.message || err);
    return fail(`Could not resend code: ${err?.message || "Please try again."}`, 500);
  }
}

import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { ok, fail, readJson } from "@/lib/api";
import { isValidPakPhone } from "@/lib/store";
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
    const rl = checkRateLimit(`register:${ip}`, { limit: 10, windowMs: 15 * 60_000 });
    if (!rl.allowed) return fail(`Too many registration attempts. Please try again in ${rl.retryAfterSeconds}s.`, 429);

    const { name, email, phone, password } = await readJson(request);
    const cleanName = String(name || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanPhone = phone ? String(phone).trim() : null;

    if (!cleanName || !cleanEmail || !password) return fail("Name, email and password are required.");
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) return fail("Please enter a valid email address.");
    if (String(password).length < 6) return fail("Password must be at least 6 characters.");
    if (cleanPhone && !isValidPakPhone(cleanPhone)) {
      return fail("Enter a valid Pakistani mobile number, e.g. 03001234567.");
    }

    const [exists, existingPending] = await Promise.all([
      prisma.user.findUnique({ where: { email: cleanEmail }, select: { id: true } }),
      prisma.pendingRegistration.findUnique({ where: { email: cleanEmail } }),
    ]);

    if (exists) return fail("An account with this email already exists. Please log in instead.", 409);

    const now = new Date();
    if (existingPending && existingPending.expiresAt > now) {
      const waitSec = getResendCooldownSeconds(existingPending.lastSentAt, now);
      if (waitSec > 0) {
        return fail(`A verification code was just sent to ${cleanEmail}. Please wait ${waitSec}s before requesting another.`, 429);
      }
    }

    const code = generateOtpCode();
    const secret = resolveOtpSecret(process.env);
    const codeHash = hashRegistrationOtp(cleanEmail, code, secret);
    const passwordHash = await bcrypt.hash(String(password), 10);
    const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

    await prisma.pendingRegistration.upsert({
      where: { email: cleanEmail },
      update: {
        name: cleanName,
        phone: cleanPhone,
        passwordHash,
        codeHash,
        attempts: 0,
        expiresAt,
        lastSentAt: now,
      },
      create: {
        email: cleanEmail,
        name: cleanName,
        phone: cleanPhone,
        passwordHash,
        codeHash,
        attempts: 0,
        expiresAt,
        lastSentAt: now,
      },
    });

    // Opportunistic cleanup of expired pending rows
    prisma.pendingRegistration.deleteMany({ where: { expiresAt: { lt: now } } }).catch(() => null);

    const settings = await getStoreSettings();
    const mailResult = await sendRegistrationOtpEmail(
      { name: cleanName, email: cleanEmail, code, expiresMinutes: OTP_TTL_MINUTES },
      settings
    );

    const allowDevPreview = process.env.NODE_ENV !== "production" && mailResult?.preview === true;
    if (!mailResult?.sent && !allowDevPreview) {
      // Remove freshly created pending record so user can immediately retry once SMTP is fixed
      if (!existingPending) {
        await prisma.pendingRegistration.delete({ where: { email: cleanEmail } }).catch(() => null);
      }
      return fail(
        "We could not send the verification email right now. Please check your email address or try again in a moment.",
        503
      );
    }

    // Do NOT create a login session here — user must verify the OTP code and then log in on /login
    return ok(
      {
        verificationRequired: true,
        email: cleanEmail,
        expiresInMinutes: OTP_TTL_MINUTES,
        cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
        message: `We sent a 6-digit verification code to ${cleanEmail}.`,
      },
      200
    );
  } catch (err) {
    console.error("[register otp error]", err?.message || err);
    return fail(`Could not send verification code: ${err?.message || "Please try again."}`, 500);
  }
}

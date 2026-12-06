import { prisma } from "@/lib/prisma";
import { ok, fail, readJson } from "@/lib/api";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getStoreSettings } from "@/lib/settings";
import { sendWelcomeEmail } from "@/lib/email";
import { evaluateOtpVerification, resolveOtpSecret } from "@/lib/registration-otp-core";

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`register-verify:${ip}`, { limit: 15, windowMs: 15 * 60_000 });
    if (!rl.allowed) {
      return fail(`Too many verification attempts. Please try again in ${rl.retryAfterSeconds}s.`, 429);
    }

    const { email, code } = await readJson(request);
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail || !/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      return fail("Please enter a valid email address.");
    }

    const existingUser = await prisma.user.findUnique({ where: { email: cleanEmail }, select: { id: true } });
    if (existingUser) {
      await prisma.pendingRegistration.delete({ where: { email: cleanEmail } }).catch(() => null);
      return fail("This email is already verified and registered. Please log in.", 409);
    }

    const pending = await prisma.pendingRegistration.findUnique({ where: { email: cleanEmail } });
    const secret = resolveOtpSecret(process.env);
    const verdict = evaluateOtpVerification(pending, code, secret, new Date());

    if (!verdict.ok) {
      if (pending) {
        if (verdict.shouldInvalidate) {
          await prisma.pendingRegistration.delete({ where: { id: pending.id } }).catch(() => null);
        } else if (verdict.incrementAttempt) {
          await prisma.pendingRegistration
            .update({
              where: { id: pending.id },
              data: { attempts: { increment: 1 } },
            })
            .catch(() => null);
        }
      }
      return fail(verdict.error, verdict.status || 400);
    }

    let createdUser;
    try {
      createdUser = await prisma.$transaction(async (tx) => {
        const freshPending = await tx.pendingRegistration.findUnique({ where: { email: cleanEmail } });
        if (!freshPending) return null;

        const user = await tx.user.create({
          data: {
            name: freshPending.name,
            email: freshPending.email,
            phone: freshPending.phone,
            password: freshPending.passwordHash,
            role: "USER",
          },
          select: { id: true, name: true, email: true, role: true },
        });

        await tx.pendingRegistration.delete({ where: { id: freshPending.id } });
        return user;
      });
    } catch (err) {
      if (err?.code === "P2002") {
        await prisma.pendingRegistration.delete({ where: { email: cleanEmail } }).catch(() => null);
        return fail("This email is already registered. Please log in.", 409);
      }
      throw err;
    }

    if (!createdUser) {
      return fail("Verification already completed or expired. Please log in or register again.", 400);
    }

    // Intentionally do NOT issue a login session cookie:
    // User is redirected to /login to sign in manually with their verified credentials.
    getStoreSettings()
      .then((settings) => sendWelcomeEmail(createdUser, settings))
      .catch(() => null);

    return ok(
      {
        verified: true,
        email: createdUser.email,
        redirectTo: `/login?verified=1&email=${encodeURIComponent(createdUser.email)}`,
        message: "Email verified! Your account has been created — please log in to continue.",
      },
      201
    );
  } catch (err) {
    console.error("[register verify error]", err?.message || err);
    return fail(`Could not verify code: ${err?.message || "Please try again."}`, 500);
  }
}

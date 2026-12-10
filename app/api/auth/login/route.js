import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";
import { ensureAdminSynced } from "@/lib/admin-sync";
import { ok, fail, readJson } from "@/lib/api";
import { validateEmail } from "@/lib/auth-validation";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`login:${ip}`, { limit: 15, windowMs: 15 * 60_000 });
    if (!rl.allowed) return fail(`Too many login attempts. Please try again in ${rl.retryAfterSeconds}s.`, 429);

    const { email, password } = await readJson(request);
    const emailCheck = validateEmail(email);
    if (!emailCheck.ok) return fail(emailCheck.error);
    const cleanEmail = emailCheck.value;
    if (!password) return fail("Email and password are required.");

    // Ensure any updated Heroku ADMIN_EMAIL / ADMIN_PASSWORD Config Vars are synced immediately
    await ensureAdminSynced();

    const cleanPassword = String(password || "").trim();
    const user = await prisma.user.findUnique({ where: { email: cleanEmail } });
    const matched =
      user &&
      ((await bcrypt.compare(String(password), user.password)) ||
        (await bcrypt.compare(cleanPassword, user.password)));
    if (!matched) {
      return fail("Incorrect email or password.", 401);
    }

    try {
      await createSession(user);
    } catch (err) {
      console.error("[login session error]", err?.message || err);
      return fail("Login session error — please verify AUTH_SECRET is set in Heroku Config Vars.", 500);
    }

    return ok({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (err) {
    console.error("[login error]", err?.message || err);
    return fail(`Server error during login: ${err?.message || "Please try again."}`, 500);
  }
}

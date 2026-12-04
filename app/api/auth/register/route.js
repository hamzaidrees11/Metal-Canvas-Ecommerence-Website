import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import { isValidPakPhone } from "@/lib/store";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getStoreSettings } from "@/lib/settings";
import { sendWelcomeEmail } from "@/lib/email";

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`register:${ip}`, { limit: 10, windowMs: 15 * 60_000 });
    if (!rl.allowed) return fail(`Too many registration attempts. Please try again in ${rl.retryAfterSeconds}s.`, 429);

    const { name, email, phone, password } = await readJson(request);
    const cleanEmail = String(email || "").trim().toLowerCase();

    if (!name?.trim() || !cleanEmail || !password) return fail("Name, email and password are required.");
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) return fail("Please enter a valid email address.");
    if (String(password).length < 6) return fail("Password must be at least 6 characters.");
    if (phone && !isValidPakPhone(phone)) return fail("Enter a valid Pakistani mobile number, e.g. 03001234567.");

    const exists = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (exists) return fail("An account with this email already exists.", 409);

    const user = await prisma.user.create({
      data: {
        name: name.trim(),
        email: cleanEmail,
        phone: phone?.trim() || null,
        password: await bcrypt.hash(String(password), 10),
      },
    });

    await createSession(user);
    getStoreSettings()
      .then((settings) => sendWelcomeEmail(user, settings))
      .catch(() => null);
    return ok({ user: { id: user.id, name: user.name, email: user.email, role: user.role } }, 201);
  } catch (err) {
    console.error("[register error]", err?.message || err);
    return fail(`Could not create account: ${err?.message || "Please try again."}`, 500);
  }
}

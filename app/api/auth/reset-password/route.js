import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { ok, fail, readJson } from "@/lib/api";
import { validatePassword } from "@/lib/auth-validation";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`reset:${ip}`, { limit: 10, windowMs: 15 * 60_000 });
  if (!rl.allowed) return fail(`Too many attempts. Please try again in ${rl.retryAfterSeconds}s.`, 429);

  const { token, password } = await readJson(request);
  const cleanToken = String(token || "").trim();
  if (!cleanToken) return fail("Reset token is missing.");
  if (!password) return fail("New password is required.");

  const user = await prisma.user.findUnique({ where: { resetToken: cleanToken } });
  if (!user || !user.resetTokenExp || user.resetTokenExp < new Date()) {
    return fail("This reset link is invalid or has expired. Please request a new one.", 400);
  }

  const pwCheck = validatePassword(password, {
    name: user.name,
    email: user.email,
    phone: user.phone || "",
  });
  if (!pwCheck.ok) return fail(pwCheck.error, 400);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      password: await bcrypt.hash(String(password), 10),
      resetToken: null,
      resetTokenExp: null,
    },
  });

  return ok({ success: true });
}

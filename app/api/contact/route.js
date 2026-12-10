import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getStoreSettings } from "@/lib/settings";
import { sendContactNotificationEmail } from "@/lib/email";
import { validateEmail, validateFullName, validatePakPhone } from "@/lib/auth-validation";

export async function GET() {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const messages = await prisma.contactMessage.findMany({ orderBy: { createdAt: "desc" } });
  return ok({ messages });
}

export async function POST(request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`contact:${ip}`, { limit: 8, windowMs: 15 * 60_000 });
  if (!rl.allowed) return fail(`Too many messages sent. Please try again in ${rl.retryAfterSeconds}s.`, 429);

  const body = await readJson(request);
  const nameCheck = validateFullName(body.name);
  if (!nameCheck.ok) return fail(nameCheck.error, 400);
  const emailCheck = validateEmail(body.email);
  if (!emailCheck.ok) return fail(emailCheck.error, 400);
  const phoneCheck = validatePakPhone(body.phone, { required: false });
  if (!phoneCheck.ok) return fail(phoneCheck.error, 400);

  const name = nameCheck.value;
  const email = emailCheck.value;
  const phone = phoneCheck.value || null;
  const subject = String(body.subject || "General Inquiry").trim();
  const message = String(body.message || "").trim();

  if (!message) return fail("Message is required.", 400);
  if (message.length < 10) return fail("Please write a bit more detail (at least 10 characters).", 400);

  const saved = await prisma.contactMessage.create({
    data: {
      name: name.slice(0, 120),
      email: email.slice(0, 160),
      phone: phone ? phone.slice(0, 30) : null,
      subject: subject.slice(0, 160),
      message: message.slice(0, 3000),
    },
  });

  const settings = await getStoreSettings();
  sendContactNotificationEmail(saved, settings).catch(() => null);

  return ok({ id: saved.id, message: "Thank you! We received your message and will reply shortly." }, 201);
}

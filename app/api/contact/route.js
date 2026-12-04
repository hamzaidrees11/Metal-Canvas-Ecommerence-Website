import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getStoreSettings } from "@/lib/settings";
import { sendContactNotificationEmail } from "@/lib/email";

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
  const name = String(body.name || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const phone = String(body.phone || "").trim() || null;
  const subject = String(body.subject || "General Inquiry").trim();
  const message = String(body.message || "").trim();

  if (!name || !email || !message) return fail("Name, email and message are required.");
  if (!/^\S+@\S+\.\S+$/.test(email)) return fail("Please enter a valid email address.");
  if (message.length < 10) return fail("Please write a bit more detail (at least 10 characters).");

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

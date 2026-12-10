import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import {
  composeCustomBrief,
  isAllowedUploadUrl,
  sanitizeCustomReferenceLink,
} from "@/lib/store";
import { validateEmail, validateFullName, validatePakPhone } from "@/lib/auth-validation";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getStoreSettings } from "@/lib/settings";
import { sendCustomRequestEmail } from "@/lib/email";

function makeRequestNo() {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const rand = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `CR-${ymd}-${rand}`;
}

export async function GET(request) {
  const user = await getCurrentUser();
  if (!user) return fail("Please log in.", 401);
  const all = user.role === "ADMIN" && request.nextUrl.searchParams.get("all") === "1";
  const requests = await prisma.customRequest.findMany({
    where: all ? {} : { userId: user.id },
    orderBy: { createdAt: "desc" },
  });
  return ok({ requests });
}

export async function POST(request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`custom-req:${ip}`, { limit: 10, windowMs: 15 * 60_000 });
  if (!rl.allowed) return fail(`Too many custom requests. Please try again in ${rl.retryAfterSeconds}s.`, 429);

  const [body, user, settings] = await Promise.all([readJson(request), getCurrentUser(), getStoreSettings()]);
  const rawIdem = request.headers.get("idempotency-key") || body.idempotencyKey || "";
  const idempotencyKey = String(rawIdem).trim().slice(0, 128) || null;
  if (idempotencyKey) {
    const dup = await prisma.customRequest.findUnique({ where: { idempotencyKey } });
    if (dup) return ok({ requestNo: dup.requestNo, id: dup.id, duplicate: true }, 200);
  }

  const name = String(body.name || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const phone = String(body.phone || "").trim();
  const city = String(body.city || "").trim();
  const itemType = String(body.title || body.itemType || "").trim();
  const dimensions = String(body.dimensions || "").trim() || null;
  const material = String(body.material || "").trim() || null;
  const finish = String(body.finish || "").trim() || null;
  const quantity = Math.min(500, Math.max(1, parseInt(body.quantity, 10) || 1));
  const budget = String(body.budget || "").trim() || null;
  const rawDescription = String(body.description || "").trim();

  if (!name || !email || !phone || !city || !itemType || !rawDescription) {
    return fail("Title, description, name, email, mobile number, and city are required.");
  }
  const nameCheck = validateFullName(name);
  if (!nameCheck.ok) return fail(nameCheck.error, 400);
  if (itemType.length < 3) return fail("Please enter a clear title (at least 3 characters).");
  const emailCheck = validateEmail(email);
  if (!emailCheck.ok) return fail(emailCheck.error, 400);
  const phoneCheck = validatePakPhone(phone, { required: true });
  if (!phoneCheck.ok) return fail(phoneCheck.error, 400);
  if (rawDescription.length < 10) return fail("Please describe your custom design in a bit more detail (10+ characters).");

  const refLinkCheck = sanitizeCustomReferenceLink(body.referenceLink);
  if (!refLinkCheck.ok) return fail(refLinkCheck.error);
  const description = composeCustomBrief(rawDescription, refLinkCheck.url);

  const rawImgs = Array.isArray(body.referenceImgs) ? body.referenceImgs : [];
  const referenceImgs = rawImgs
    .filter((u) => isAllowedUploadUrl(u))
    .map((u) => u.trim().slice(0, 500))
    .slice(0, 3);

  const saved = await prisma.customRequest.create({
    data: {
      requestNo: makeRequestNo(),
      ...(idempotencyKey ? { idempotencyKey } : {}),
      userId: user?.id ?? null,
      name: nameCheck.value.slice(0, 120),
      email: emailCheck.value.slice(0, 160),
      phone: phoneCheck.value.slice(0, 30),
      city: city.slice(0, 80),
      itemType: itemType.slice(0, 120),
      dimensions: dimensions ? dimensions.slice(0, 120) : null,
      material: material ? material.slice(0, 120) : null,
      finish: finish ? finish.slice(0, 120) : null,
      quantity,
      budget: budget ? budget.slice(0, 80) : null,
      description: description.slice(0, 3000),
      referenceImgs: JSON.stringify(referenceImgs),
    },
  });

  sendCustomRequestEmail(saved, settings).catch(() => null);

  return ok({ requestNo: saved.requestNo, id: saved.id }, 201);
}

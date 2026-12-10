import { requireAdmin } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import { getStoreSettings, saveStoreSettings } from "@/lib/settings";
import { validateEmail } from "@/lib/auth-validation";

export async function GET() {
  const settings = await getStoreSettings();
  return ok({ settings });
}

export async function PUT(request) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const body = await readJson(request);
  if (body.email !== undefined) {
    const emailCheck = validateEmail(body.email);
    if (!emailCheck.ok) return fail(emailCheck.error);
  }
  if (body.phone !== undefined) {
    const rawPhone = String(body.phone || "").trim();
    if (!rawPhone || /[A-Za-z]/.test(rawPhone) || !/^[+\d\s-]{7,20}$/.test(rawPhone)) {
      return fail("Support phone number cannot contain letters or text — digits only (e.g. +92 300 1234567).");
    }
  }
  if (body.shippingFee !== undefined) {
    const fee = Number(body.shippingFee);
    if (!Number.isFinite(fee) || fee < 0) return fail("Shipping fee must be 0 or more.");
  }
  if (body.freeShippingThreshold !== undefined) {
    const thresh = Number(body.freeShippingThreshold);
    if (!Number.isFinite(thresh) || thresh < 0) return fail("Free shipping threshold must be 0 or more.");
  }
  const settings = await saveStoreSettings(body);
  return ok({ settings });
}

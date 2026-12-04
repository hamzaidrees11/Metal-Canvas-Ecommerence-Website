import { requireAdmin } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import { getStoreSettings, saveStoreSettings } from "@/lib/settings";

export async function GET() {
  const settings = await getStoreSettings();
  return ok({ settings });
}

export async function PUT(request) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const body = await readJson(request);
  if (body.email !== undefined && !/^\S+@\S+\.\S+$/.test(String(body.email).trim())) {
    return fail("Please enter a valid store email address.");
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

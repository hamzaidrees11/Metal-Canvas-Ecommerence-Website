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
  const settings = await saveStoreSettings(body);
  return ok({ settings });
}

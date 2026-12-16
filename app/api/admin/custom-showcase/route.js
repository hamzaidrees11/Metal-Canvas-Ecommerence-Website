import { requireAdmin } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import {
  MAX_SHOWCASE_ITEMS,
  validateShowcaseInput,
} from "@/lib/custom-showcase-core";
import {
  getFreshCustomShowcaseItems,
  saveCustomShowcaseItems,
} from "@/lib/custom-showcase";

export const dynamic = "force-dynamic";

// GET /api/admin/custom-showcase -> Admin list of all completed custom projects
export async function GET() {
  const admin = await requireAdmin();
  if (!admin) return fail("Admin access required.", 403);
  const items = await getFreshCustomShowcaseItems();
  return ok({ items });
}

// POST /api/admin/custom-showcase -> Add a new completed custom product to the Custom Design page showcase
export async function POST(request) {
  const admin = await requireAdmin();
  if (!admin) return fail("Admin access required.", 403);

  const body = await readJson(request);
  const check = validateShowcaseInput(body);
  if (!check.ok) return fail(check.error, 400);

  const existing = await getFreshCustomShowcaseItems();
  if (existing.length >= MAX_SHOWCASE_ITEMS) {
    return fail(`Maximum of ${MAX_SHOWCASE_ITEMS} showcase projects reached. Please remove an older project first.`, 400);
  }

  const next = [check.item, ...existing];
  const saved = await saveCustomShowcaseItems(next);
  return ok({ item: check.item, items: saved }, 201);
}

// PATCH /api/admin/custom-showcase -> Edit an existing completed project or toggle visibility
export async function PATCH(request) {
  const admin = await requireAdmin();
  if (!admin) return fail("Admin access required.", 403);

  const body = await readJson(request);
  const targetId = String(body.id || "").trim();
  if (!targetId) return fail("Project ID is required.", 400);

  const existing = await getFreshCustomShowcaseItems();
  const idx = existing.findIndex((it) => it.id === targetId);
  if (idx === -1) return fail("Showcase project not found.", 404);

  const current = existing[idx];
  const merged = {
    ...current,
    ...body,
    id: current.id,
    createdAt: current.createdAt,
  };
  const check = validateShowcaseInput(merged, {
    existingId: current.id,
    existingCreatedAt: current.createdAt,
  });
  if (!check.ok) return fail(check.error, 400);

  const next = existing.map((it, i) => (i === idx ? check.item : it));
  const saved = await saveCustomShowcaseItems(next);
  return ok({ item: check.item, items: saved });
}

// DELETE /api/admin/custom-showcase?id=... -> Remove a completed project from the showcase
export async function DELETE(request) {
  const admin = await requireAdmin();
  if (!admin) return fail("Admin access required.", 403);

  const urlId = request.nextUrl?.searchParams?.get("id") || "";
  let targetId = String(urlId).trim();
  if (!targetId) {
    const body = await readJson(request);
    targetId = String(body?.id || "").trim();
  }
  if (!targetId) return fail("Project ID is required.", 400);

  const existing = await getFreshCustomShowcaseItems();
  const next = existing.filter((it) => it.id !== targetId);
  if (next.length === existing.length) {
    return fail("Showcase project not found.", 404);
  }

  const saved = await saveCustomShowcaseItems(next);
  return ok({ deleted: true, items: saved });
}

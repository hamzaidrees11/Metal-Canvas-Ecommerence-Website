import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";

async function getId(ctx) {
  const n = parseInt((await ctx.params).id, 10);
  return Number.isFinite(n) ? n : null;
}

export async function PUT(request, ctx) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const id = await getId(ctx);
  if (!id) return fail("Coupon not found.", 404);
  const body = await readJson(request);

  const existing = await prisma.coupon.findUnique({ where: { id } });
  if (!existing) return fail("Coupon not found.", 404);

  const data = {};
  if (body.active !== undefined) data.active = Boolean(body.active);
  if (body.autoApply !== undefined) data.autoApply = Boolean(body.autoApply);
  if (body.firstOrderOnly !== undefined) data.firstOrderOnly = Boolean(body.firstOrderOnly);
  if (body.value !== undefined) {
    if (existing.type === "FREE_SHIPPING") {
      data.value = 0;
    } else {
      const v = parseInt(body.value, 10);
      if (!Number.isFinite(v) || v <= 0) return fail("Invalid discount value.");
      if (existing.type === "PERCENT" && v > 90) return fail("Percentage discount cannot exceed 90%.");
      data.value = v;
    }
  }
  if (body.minOrder !== undefined) data.minOrder = Math.max(0, parseInt(body.minOrder, 10) || 0);
  if (body.maxUses !== undefined) data.maxUses = body.maxUses ? Math.max(1, parseInt(body.maxUses, 10)) : null;
  if (body.expiresAt !== undefined) {
    if (!body.expiresAt) {
      data.expiresAt = null;
    } else {
      const d = new Date(body.expiresAt);
      if (Number.isNaN(d.getTime())) return fail("Invalid expiry date.");
      data.expiresAt = d;
    }
  }

  try {
    const coupon = await prisma.coupon.update({ where: { id }, data });
    return ok({ coupon });
  } catch {
    return fail("Coupon not found.", 404);
  }
}

export async function DELETE(_request, ctx) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const id = await getId(ctx);
  if (!id) return fail("Coupon not found.", 404);
  await prisma.coupon.delete({ where: { id } }).catch(() => null);
  return ok({ deleted: true });
}

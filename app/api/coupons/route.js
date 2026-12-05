import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";

export async function GET() {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const coupons = await prisma.coupon.findMany({ orderBy: { createdAt: "desc" } });
  return ok({ coupons });
}

export async function POST(request) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const body = await readJson(request);
  const code = String(body.code || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  const type = body.type === "FIXED" ? "FIXED" : body.type === "FREE_SHIPPING" ? "FREE_SHIPPING" : "PERCENT";
  const value = type === "FREE_SHIPPING" ? 0 : parseInt(body.value, 10);
  const minOrder = Math.max(0, parseInt(body.minOrder, 10) || 0);
  const maxUses = body.maxUses ? parseInt(body.maxUses, 10) : null;
  const expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;
  const autoApply = Boolean(body.autoApply);
  const firstOrderOnly = Boolean(body.firstOrderOnly);

  if (code.length < 3) return fail("Coupon code must be at least 3 characters (letters/numbers).");
  if (type !== "FREE_SHIPPING" && (!Number.isFinite(value) || value <= 0)) return fail("Discount value must be greater than 0.");
  if (type === "PERCENT" && value > 90) return fail("Percentage discount cannot exceed 90%.");
  if (maxUses !== null && (!Number.isFinite(maxUses) || maxUses < 1)) return fail("Max uses must be 1 or more.");
  if (expiresAt && Number.isNaN(expiresAt.getTime())) return fail("Invalid expiry date.");

  if (await prisma.coupon.findUnique({ where: { code } })) return fail("A coupon with that code already exists.", 409);

  const coupon = await prisma.coupon.create({
    data: {
      code,
      type,
      value,
      minOrder,
      maxUses,
      expiresAt,
      active: body.active === undefined ? true : Boolean(body.active),
      autoApply,
      firstOrderOnly,
    },
  });
  return ok({ coupon }, 201);
}

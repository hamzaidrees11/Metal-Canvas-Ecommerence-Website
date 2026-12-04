import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

// GET /api/stock-alerts (Admin) -> list pending back-in-stock subscribers
export async function GET() {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const alerts = await prisma.stockAlert.findMany({
    where: { notified: false },
    include: { product: { select: { id: true, name: true, slug: true, stock: true } } },
    orderBy: { createdAt: "desc" },
  });
  return ok({ alerts });
}

// POST /api/stock-alerts -> subscribe customer email for automated back-in-stock notification
export async function POST(request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`stock-alert:${ip}`, { limit: 15, windowMs: 15 * 60_000 });
  if (!rl.allowed) return fail(`Too many requests. Please try again in ${rl.retryAfterSeconds}s.`, 429);

  const body = await readJson(request);
  const productId = parseInt(body.productId, 10);
  const email = String(body.email || "").trim().toLowerCase();
  const variantLabel = body.variantLabel ? String(body.variantLabel).trim().slice(0, 120) : null;

  if (!Number.isFinite(productId) || productId <= 0) return fail("Invalid product.");
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) return fail("Please enter a valid email address.");

  const product = await prisma.product.findFirst({ where: { id: productId, active: true } });
  if (!product) return fail("Product not found.", 404);

  const existing = await prisma.stockAlert.findFirst({
    where: { productId, email, variantLabel, notified: false },
  });
  if (existing) {
    return ok({ subscribed: true, message: "You are already subscribed — we will email you as soon as this piece is restocked!" });
  }

  await prisma.stockAlert.create({
    data: { productId, email, variantLabel },
  });

  return ok(
    { subscribed: true, message: "Subscribed! We will automatically email you the moment this piece is back in stock." },
    201
  );
}

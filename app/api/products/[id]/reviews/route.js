import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getReviewEligibility } from "@/lib/reviews";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache";
import { ok, fail, readJson } from "@/lib/api";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { validateFullName } from "@/lib/auth-validation";

async function getProductId(ctx) {
  const n = parseInt((await ctx.params).id, 10);
  return Number.isFinite(n) ? n : null;
}

export async function GET(_request, ctx) {
  const productId = await getProductId(ctx);
  if (!productId) return fail("Product not found.", 404);
  const reviews = await prisma.review.findMany({
    where: { productId, approved: true },
    orderBy: { createdAt: "desc" },
  });
  return ok({ reviews });
}

export async function POST(request, ctx) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`review:${ip}`, { limit: 10, windowMs: 30 * 60_000 });
  if (!rl.allowed) return fail(`Too many review submissions. Please try again in ${rl.retryAfterSeconds}s.`, 429);

  const user = await getCurrentUser();
  if (!user) {
    return fail("Please log in to your account to submit a verified customer review.", 401);
  }

  const productId = await getProductId(ctx);
  if (!productId) return fail("Product not found.", 404);

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || !product.active) return fail("Product not found.", 404);

  // Strict server-side verified-purchase check: only buyers who actually purchased THIS product may review it
  const elig = await getReviewEligibility(prisma, { user, productId });
  if (!elig.canReview) {
    return fail(elig.message || "Only verified buyers of this product can leave a review.", elig.httpStatus || 403);
  }

  const body = await readJson(request);
  const nameCheck = validateFullName(body.name || user.name || "");
  if (!nameCheck.ok) return fail(nameCheck.error, 400);
  const name = nameCheck.value;
  const city = String(body.city || user.city || "").trim() || null;
  const rating = parseInt(body.rating, 10);
  const comment = String(body.comment || "").trim();

  if (!Number.isFinite(rating) || rating < 1 || rating > 5) return fail("Rating must be between 1 and 5 stars.");
  if (comment.length < 6) return fail("Please write at least a short review (6+ characters).");

  const review = await prisma.review.create({
    data: {
      productId,
      userId: user.id,
      orderId: elig.verifiedOrderId,
      verifiedPurchase: true,
      name: name.slice(0, 80),
      city: city ? city.slice(0, 80) : null,
      rating,
      comment: comment.slice(0, 1200),
      approved: true,
    },
  });

  invalidateCacheTags(CACHE_TAGS.REVIEWS, CACHE_TAGS.PRODUCTS);
  return ok({ review }, 201);
}

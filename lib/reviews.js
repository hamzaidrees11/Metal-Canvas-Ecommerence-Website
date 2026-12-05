import "server-only";
import { VERIFIED_REVIEW_ORDER_STATUSES, classifyReviewEligibility } from "./reviews-core";

/**
 * Server-side check verifying that `user` is logged in, purchased THIS exact `productId`
 * in a non-cancelled, confirmed/shipped/delivered order, and has not already reviewed it.
 */
export async function getReviewEligibility(db, { user, productId }) {
  if (!user || !user.id) {
    return { ...classifyReviewEligibility({ loggedIn: false }), verifiedOrderId: null };
  }

  const buyerMatch = [
    { userId: Number(user.id) },
    ...(user.email ? [{ email: { equals: String(user.email).trim().toLowerCase(), mode: "insensitive" } }] : []),
  ];

  const [existingReview, verifiedOrder] = await Promise.all([
    db.review.findFirst({
      where: { productId: Number(productId), userId: Number(user.id) },
      select: { id: true },
    }),
    db.order.findFirst({
      where: {
        OR: buyerMatch,
        status: { in: VERIFIED_REVIEW_ORDER_STATUSES },
        items: { some: { productId: Number(productId) } },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    }),
  ]);

  if (existingReview) {
    return { ...classifyReviewEligibility({ loggedIn: true, hasExistingReview: true }), verifiedOrderId: null };
  }

  if (verifiedOrder) {
    return {
      ...classifyReviewEligibility({ loggedIn: true, hasVerifiedOrder: true }),
      verifiedOrderId: verifiedOrder.id,
    };
  }

  // Check if the customer has a PENDING order for this item so we can show a helpful status message
  const pendingOrder = await db.order.findFirst({
    where: {
      OR: buyerMatch,
      status: "PENDING",
      items: { some: { productId: Number(productId) } },
    },
    select: { id: true },
  });

  return {
    ...classifyReviewEligibility({
      loggedIn: true,
      hasVerifiedOrder: false,
      hasPendingOrder: Boolean(pendingOrder),
    }),
    verifiedOrderId: null,
  };
}

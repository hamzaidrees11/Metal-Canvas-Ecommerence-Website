// Pure, test-safe verified-buyer review eligibility rules.
// Only confirmed, shipped, or delivered orders count as verified purchases (blocks fake PENDING COD or CANCELLED orders).
export const VERIFIED_REVIEW_ORDER_STATUSES = ["CONFIRMED", "SHIPPED", "DELIVERED"];

/**
 * Classifies whether a user may submit a product review.
 * Returns { canReview, status, httpStatus, message }.
 */
export function classifyReviewEligibility({
  loggedIn = false,
  hasVerifiedOrder = false,
  hasPendingOrder = false,
  hasExistingReview = false,
} = {}) {
  if (!loggedIn) {
    return {
      canReview: false,
      status: "login_required",
      httpStatus: 401,
      message: "Please log in to your account to submit a verified customer review.",
    };
  }
  if (hasExistingReview) {
    return {
      canReview: false,
      status: "already_reviewed",
      httpStatus: 409,
      message: "You have already submitted a verified review for this product.",
    };
  }
  if (hasVerifiedOrder) {
    return {
      canReview: true,
      status: "eligible",
      httpStatus: 200,
      message: null,
    };
  }
  if (hasPendingOrder) {
    return {
      canReview: false,
      status: "order_pending",
      httpStatus: 403,
      message: "Your order for this product is pending confirmation. You can post a verified review once it is confirmed or delivered.",
    };
  }
  return {
    canReview: false,
    status: "not_purchased",
    httpStatus: 403,
    message: "Only verified customers who purchased this product from their account can leave a review.",
  };
}

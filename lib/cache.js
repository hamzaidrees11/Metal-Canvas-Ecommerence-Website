import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";

export const CACHE_TAGS = {
  SETTINGS: "store-settings",
  CONTENT: "site-content",
  CATEGORIES: "categories",
  PRODUCTS: "products",
  REVIEWS: "reviews",
};

/**
 * Immediately invalidates Next.js Data Cache entries for the given tags so admin edits,
 * new reviews, and order stock updates appear right away on the next request.
 * Safe no-op outside a Next.js request context (e.g. unit tests or CLI scripts).
 */
export function invalidateCacheTags(...tags) {
  const unique = [...new Set(tags.filter(Boolean))];
  for (const tag of unique) {
    try {
      revalidateTag(tag, { expire: 0 });
    } catch {
      // Ignore outside Next.js server runtime (e.g. standalone scripts/tests)
    }
  }
}

export function safeRevalidatePath(path, type) {
  try {
    revalidatePath(path, type);
  } catch {
    // Ignore outside Next.js server runtime
  }
}

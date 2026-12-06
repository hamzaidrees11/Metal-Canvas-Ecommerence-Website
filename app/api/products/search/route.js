import { ok } from "@/lib/api";
import { searchCatalogSuggestions } from "@/lib/catalog";

// GET /api/products/search?q=kona%20shelf -> Instant smart search suggestions
export async function GET(request) {
  const q = request.nextUrl.searchParams.get("q") || "";
  const limitRaw = parseInt(request.nextUrl.searchParams.get("limit") || "6", 10);
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(12, limitRaw)) : 6;
  const result = await searchCatalogSuggestions(q, limit);
  return ok(result);
}

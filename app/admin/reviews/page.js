import { prisma } from "@/lib/prisma";
import AdminReviewsClient from "@/components/AdminReviewsClient";

export const dynamic = "force-dynamic";

export default async function AdminReviewsPage() {
  const reviews = await prisma.review.findMany({
    include: { product: { select: { name: true, slug: true } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Moderation</span>
          <h1 style={{ marginTop: "0.25rem" }}>Customer reviews ({reviews.length})</h1>
        </div>
      </div>
      <AdminReviewsClient
        reviews={reviews.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }))}
      />
    </>
  );
}

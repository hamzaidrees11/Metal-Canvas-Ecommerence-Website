import { prisma } from "@/lib/prisma";
import AdminCategoriesClient from "@/components/AdminCategoriesClient";

export const dynamic = "force-dynamic";

export default async function AdminCategoriesPage() {
  const categories = await prisma.category.findMany({
    orderBy: [{ parentId: "asc" }, { sortOrder: "asc" }, { id: "asc" }],
    include: { _count: { select: { products: true } } },
  });

  return (
    <>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Navigation &amp; Catalog</span>
          <h1 style={{ marginTop: "0.25rem" }}>Categories &amp; Sub-Categories ({categories.length})</h1>
        </div>
      </div>
      <AdminCategoriesClient initialCategories={categories} />
    </>
  );
}

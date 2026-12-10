import { prisma } from "@/lib/prisma";
import { getStoreSettings } from "@/lib/settings";
import AdminCategoriesClient from "@/components/AdminCategoriesClient";

export const dynamic = "force-dynamic";

export default async function AdminCategoriesPage() {
  const [categories, settings] = await Promise.all([
    prisma.category.findMany({
      orderBy: [{ parentId: "asc" }, { sortOrder: "asc" }, { id: "asc" }],
      include: { _count: { select: { products: true } } },
    }),
    getStoreSettings(),
  ]);

  return (
    <>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Catalog</span>
          <h1 style={{ marginTop: "0.25rem" }}>Categories ({categories.length})</h1>
        </div>
      </div>
      <AdminCategoriesClient
        initialCategories={categories}
        initialShowBrowseCategories={Boolean(settings.showBrowseCategories)}
      />
    </>
  );
}

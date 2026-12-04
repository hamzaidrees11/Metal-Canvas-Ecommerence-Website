import { getCategories } from "@/lib/catalog";
import ProductForm from "@/components/ProductForm";

export const dynamic = "force-dynamic";

export default async function NewProductPage() {
  const categories = await getCategories();
  return (
    <>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Catalog</span>
          <h1 style={{ marginTop: "0.25rem" }}>Add product</h1>
        </div>
      </div>
      <ProductForm categories={categories} />
    </>
  );
}

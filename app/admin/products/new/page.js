import { getCategories } from "@/lib/catalog";
import { getStoreSettings } from "@/lib/settings";
import ProductForm from "@/components/ProductForm";

export const dynamic = "force-dynamic";

export default async function NewProductPage() {
  const [categories, settings] = await Promise.all([getCategories(), getStoreSettings()]);
  return (
    <>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Catalog</span>
          <h1 style={{ marginTop: "0.25rem" }}>Add product</h1>
        </div>
      </div>
      <ProductForm categories={categories} cardPaymentEnabled={Boolean(settings.cardPaymentEnabled)} />
    </>
  );
}

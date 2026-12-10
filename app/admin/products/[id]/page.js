import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCategories } from "@/lib/catalog";
import { getStoreSettings } from "@/lib/settings";
import ProductForm from "@/components/ProductForm";

export const dynamic = "force-dynamic";

export default async function EditProductPage({ params }) {
  const id = parseInt((await params).id, 10);
  const [product, categories, settings] = await Promise.all([
    Number.isFinite(id) ? prisma.product.findUnique({ where: { id } }) : null,
    getCategories(),
    getStoreSettings(),
  ]);
  if (!product) notFound();

  return (
    <>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Catalog</span>
          <h1 style={{ marginTop: "0.25rem" }}>Edit product</h1>
        </div>
      </div>
      <ProductForm
        categories={categories}
        product={product}
        cardPaymentEnabled={Boolean(settings.cardPaymentEnabled)}
      />
    </>
  );
}

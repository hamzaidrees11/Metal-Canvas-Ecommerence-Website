import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatPKR, optimizeImageUrl } from "@/lib/store";
import AdminProductActions from "@/components/AdminProductActions";

export const dynamic = "force-dynamic";

export default async function AdminProductsPage() {
  const products = await prisma.product.findMany({
    select: {
      id: true,
      name: true,
      image: true,
      size: true,
      price: true,
      comparePrice: true,
      stock: true,
      active: true,
      allowCod: true,
      featured: true,
      category: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Catalog</span>
          <h1 style={{ marginTop: "0.25rem" }}>Products ({products.length})</h1>
        </div>
        <Link href="/admin/products/new" className="btn btn-brass btn-sm" id="new-product-btn">
          + Add product
        </Link>
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Category</th>
              <th>Price</th>
              <th>Stock</th>
              <th>State</th>
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id}>
                <td>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                    <img
                      src={optimizeImageUrl(p.image, 120)}
                      alt=""
                      className="thumb"
                      loading="lazy"
                      decoding="async"
                    />
                    <div>
                      <strong>{p.name}</strong>
                      <div className="muted" style={{ fontSize: "0.8rem" }}>{p.size}</div>
                    </div>
                  </div>
                </td>
                <td>{p.category.name}</td>
                <td className="num">
                  <strong>{formatPKR(p.price)}</strong>
                  {p.comparePrice && (
                    <div className="muted" style={{ fontSize: "0.78rem" }}>
                      <s>{formatPKR(p.comparePrice)}</s>
                    </div>
                  )}
                </td>
                <td className="num">
                  <span style={{ color: p.stock <= 5 ? "var(--warn)" : undefined, fontWeight: p.stock <= 5 ? 700 : 400 }}>
                    {p.stock}
                  </span>
                </td>
                <td>
                  <span className={`badge ${p.active ? "badge-DELIVERED" : "badge-CANCELLED"}`}>
                    {p.active ? "Active" : "Archived"}
                  </span>
                  <span
                    className={`badge ${p.allowCod ? "badge-CONFIRMED" : "badge-IN_PRODUCTION"}`}
                    style={{ marginLeft: "0.35rem" }}
                  >
                    {p.allowCod ? "COD" : "Advance Only"}
                  </span>
                  {p.featured && (
                    <span className="badge" style={{ marginLeft: "0.35rem" }}>
                      Featured
                    </span>
                  )}
                </td>
                <td>
                  <AdminProductActions id={p.id} name={p.name} active={p.active} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

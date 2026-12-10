import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getStoreSettings } from "@/lib/settings";
import { getSiteContent } from "@/lib/site-content";
import { formatPKR, optimizeImageUrl, paymentLabel } from "@/lib/store";
import { parseBankPaymentRef } from "@/lib/payment-validation";
import BrandLogo from "@/components/BrandLogo";
import PrintButton from "@/components/PrintButton";

export const dynamic = "force-dynamic";

export default async function AdminOrderInvoicePage({ params }) {
  const id = parseInt((await params).id, 10);
  if (!Number.isFinite(id)) notFound();

  const [order, settings, content] = await Promise.all([
    prisma.order.findUnique({ where: { id }, include: { items: true } }),
    getStoreSettings(),
    getSiteContent(),
  ]);
  if (!order) notFound();

  return (
    <>
      <div className="admin-head no-print">
        <div>
          <span className="eyebrow">Invoice &amp; Packing Slip</span>
          <h1 style={{ marginTop: "0.25rem" }}>{order.orderNo}</h1>
        </div>
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <Link href="/admin/orders" className="btn btn-ghost btn-sm">
            ← Back to orders
          </Link>
          <PrintButton />
        </div>
      </div>

      <article className="invoice-sheet">
        <header className="invoice-head">
          <div>
            <div className="logo" style={{ fontSize: "1.6rem" }}>
              <BrandLogo brand={content.brand} storeName={settings.storeName} maxHeight={44} />
            </div>
            <div style={{ fontSize: "0.9rem", color: "#555", marginTop: "0.35rem" }}>
              {settings.city} · {settings.phone} · {settings.email}
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <strong style={{ fontSize: "1.1rem", display: "block" }}>INVOICE</strong>
            <div>Order #: <strong>{order.orderNo}</strong></div>
            <div>Date: {new Date(order.createdAt).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })}</div>
          </div>
        </header>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))", gap: "1.5rem", marginBottom: "1.75rem" }}>
          <div>
            <div style={{ fontSize: "0.78rem", textTransform: "uppercase", color: "#666", fontWeight: 700 }}>Ship To</div>
            <strong>{order.name}</strong>
            <div>{order.address}</div>
            <div>
              {order.city}, {order.province}
            </div>
            <div>Phone: {order.phone}</div>
            <div>Email: {order.email}</div>
          </div>
          <div>
            <div style={{ fontSize: "0.78rem", textTransform: "uppercase", color: "#666", fontWeight: 700 }}>Payment &amp; Dispatch</div>
            <div>Method: <strong>{paymentLabel(order.paymentMethod)}</strong></div>
            <div>Payment Status: <strong>{order.paymentStatus.replace("_", " ")}</strong></div>
            {(() => {
              const bankPay = parseBankPaymentRef(order.paymentRef);
              if (!bankPay.summary && !bankPay.receiptUrl) return null;
              return (
                <>
                  {bankPay.summary && <div>Payment Info: {bankPay.summary}</div>}
                  {bankPay.receiptUrl && (
                    <div>
                      Payment Receipt: <strong>Attached</strong>{" "}
                      <a href={bankPay.receiptUrl} target="_blank" rel="noreferrer" className="link no-print">
                        (View Receipt ↗)
                      </a>
                    </div>
                  )}
                </>
              );
            })()}
            <div>Order Status: <strong>{order.status}</strong></div>
            {order.trackingNo && (
              <div>
                Courier: {order.courier || "Courier"} · <strong>{order.trackingNo}</strong>
              </div>
            )}
          </div>
        </div>

        <table className="table" style={{ border: "1px solid #ddd" }}>
          <thead>
            <tr>
              <th>Item</th>
              <th style={{ textAlign: "right" }}>Price</th>
              <th style={{ textAlign: "right" }}>Qty</th>
              <th style={{ textAlign: "right" }}>Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((it) => (
              <tr key={it.id}>
                <td>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
                    {it.image && (
                      <img
                        src={optimizeImageUrl(it.image, 120)}
                        alt=""
                        style={{ width: 44, height: 44, objectFit: "cover", borderRadius: 6, border: "1px solid #ddd", flexShrink: 0 }}
                      />
                    )}
                    <div>
                      <strong>{it.name}</strong>
                      {it.variantLabel && <div style={{ fontSize: "0.82rem", color: "#555" }}>Colour / Variant: <strong>{it.variantLabel}</strong></div>}
                      {it.customText && <div style={{ fontSize: "0.82rem", color: "#555" }}>Custom: “{it.customText}”</div>}
                    </div>
                  </div>
                </td>
                <td className="num">{formatPKR(it.price)}</td>
                <td className="num">{it.quantity}</td>
                <td className="num">{formatPKR(it.price * it.quantity)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div style={{ maxWidth: 300, marginLeft: "auto", marginTop: "1.25rem" }}>
          <div className="summary-row">
            <span>Subtotal</span>
            <span>{formatPKR(order.subtotal)}</span>
          </div>
          {order.discount > 0 && (
            <div className="summary-row">
              <span>Discount ({order.couponCode})</span>
              <span>−{formatPKR(order.discount)}</span>
            </div>
          )}
          <div className="summary-row">
            <span>Delivery</span>
            <span>{order.shipping === 0 ? "Free" : formatPKR(order.shipping)}</span>
          </div>
          <div className="summary-row summary-total">
            <span>Total {order.paymentMethod === "COD" && order.paymentStatus !== "PAID" ? "(COD Due)" : ""}</span>
            <span>{formatPKR(order.total)}</span>
          </div>
        </div>

        {order.notes && (
          <div style={{ marginTop: "1.5rem", padding: "0.75rem", background: "#f7f5f0", borderRadius: 6, fontSize: "0.9rem" }}>
            <strong>Order Notes:</strong> {order.notes}
          </div>
        )}

        <footer style={{ marginTop: "2rem", paddingTop: "1rem", borderTop: "1px solid #ddd", fontSize: "0.82rem", color: "#666", textAlign: "center" }}>
          Shukriya for supporting Pakistani craftsmanship · {settings.storeName} · 1-Year Rust-Proof Finish Warranty
        </footer>
      </article>
    </>
  );
}

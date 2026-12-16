import BrandLogo from "./BrandLogo";
import { customPaymentStatusLabel, customStatusLabel, formatPKR, getCustomPaymentState } from "@/lib/store";
import { calculateCustomReceiptTotals, orderSourceLabel, sanitizeOrderSource, splitAdminNotesAndReceipt } from "@/lib/custom-receipt";

/**
 * Renders the Official Metal Canvas Original Receipt & Cost Breakdown for Custom Orders.
 * Used on both the Admin Printable Receipt page (/admin/custom-orders/[id]/receipt)
 * and the Customer Online Portal (My Account & Track Order).
 * Deliberately excludes courier tracking IDs and focuses on transparent itemized costs
 * (Materials, Machinery/Electricity, Service Charges) + City-Based Delivery Cost.
 */
export default function CustomReceiptSheet({
  request,
  receipt: receiptProp = null,
  settings = {},
  brand = null,
  compact = false,
}) {
  const { notes: plainNotes, receipt: parsedReceipt } = splitAdminNotesAndReceipt(request?.adminNotes);
  const receipt = receiptProp || parsedReceipt;
  if (!receipt) return null;

  const totals = calculateCustomReceiptTotals(receipt);
  const pay = getCustomPaymentState({
    ...request,
    quotedPrice: totals.grandTotal || request?.quotedPrice || 0,
  });
  const issuedAtRaw = receipt.issuedAt || request?.updatedAt || request?.createdAt || null;
  const issuedDate = issuedAtRaw ? new Date(issuedAtRaw) : null;
  const issuedDateLabel =
    issuedDate && !Number.isNaN(issuedDate.getTime())
      ? issuedDate.toLocaleDateString("en-PK", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : "—";
  const cityLabel = receipt.shippingCity || request?.city || "Pakistan";
  const orderSource = sanitizeOrderSource(receipt.orderSource, "WEBSITE");
  const deliveryAddress = String(receipt.deliveryAddress || "").trim();

  return (
    <article
      className={`invoice-sheet custom-receipt-sheet ${compact ? "is-compact" : ""}`}
      id={`official-receipt-${request?.requestNo || "custom"}`}
    >
      <header className="invoice-head custom-receipt-head">
        <div>
          <div className="logo" style={{ fontSize: compact ? "1.35rem" : "1.6rem" }}>
            <BrandLogo brand={brand} storeName={settings.storeName || "Metal Canvas"} maxHeight={compact ? 36 : 44} />
          </div>
          <div className="custom-receipt-store-meta">
            {settings.city ? `${settings.city}` : "Lahore, Pakistan"}
            {settings.phone ? ` · ${settings.phone}` : ""}
            {settings.email ? ` · ${settings.email}` : ""}
          </div>
        </div>
        <div className="custom-receipt-badge-col">
          <span className="receipt-original-stamp">ORIGINAL RECEIPT</span>
          <div className="custom-receipt-meta-lines">
            <div>
              Receipt #: <strong>{receipt.receiptNo || `MCR-${request?.requestNo || ""}`}</strong>
            </div>
            <div>
              Custom Ref: <strong>{request?.requestNo}</strong>
            </div>
            <div>Issued: {issuedDateLabel}</div>
          </div>
        </div>
      </header>

      <div className="custom-receipt-parties">
        <div>
          <div className="receipt-section-label">Customer Details</div>
          <strong>{request?.name}</strong>
          {deliveryAddress && <div>{deliveryAddress}</div>}
          <div>{cityLabel}</div>
          <div>Phone: {request?.phone}</div>
          {request?.email && <div>Email: {request.email}</div>}
        </div>
        <div>
          <div className="receipt-section-label">Custom Fabrication Summary</div>
          <div>
            Product: <strong>{request?.itemType}</strong>
          </div>
          {orderSource !== "WEBSITE" && (
            <div>
              Order Source: <strong>{orderSourceLabel(orderSource)}</strong>
            </div>
          )}
          <div>
            Order Status: <strong>{customStatusLabel(request?.status)}</strong>
          </div>
          <div>
            Payment Status: <strong>{customPaymentStatusLabel(request?.paymentStatus)}</strong>
          </div>
          {receipt.estimatedDays && (
            <div>
              Estimated Crafting Time: <strong>{receipt.estimatedDays}</strong>
            </div>
          )}
        </div>
      </div>

      <div className="custom-receipt-sections">
        {totals.sections.map((sec) => (
          <div className="custom-receipt-group" key={sec.id}>
            <div className="custom-receipt-group-head">
              <strong>{sec.title}</strong>
              <span>{formatPKR(sec.subtotal)}</span>
            </div>
            <div className="table-wrap" style={{ borderRadius: "0 0 var(--radius-sm) var(--radius-sm)", borderTop: 0 }}>
              <table className="table custom-receipt-table">
                <thead>
                  <tr>
                    <th style={{ width: 34 }}>#</th>
                    <th>Description / Expense</th>
                    <th style={{ textAlign: "right" }}>Qty</th>
                    <th style={{ textAlign: "right" }}>Rate (PKR)</th>
                    <th style={{ textAlign: "right" }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {sec.items.map((it, idx) => (
                    <tr key={it.id || idx}>
                      <td className="muted">{idx + 1}</td>
                      <td>
                        <strong>{it.name}</strong>
                      </td>
                      <td className="num" style={{ textAlign: "right" }}>
                        {it.qty}
                        {it.unit ? ` ${it.unit}` : ""}
                      </td>
                      <td className="num" style={{ textAlign: "right" }}>
                        {formatPKR(it.unitPrice)}
                      </td>
                      <td className="num" style={{ textAlign: "right" }}>
                        <strong>{formatPKR(it.lineTotal)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>

      <div className="custom-receipt-bottom-grid">
        <div className="custom-receipt-schedule">
          <div className="receipt-section-label">60% / 40% Custom Payment Schedule</div>
          <div className="receipt-milestone-row">
            <div>
              <strong>Stage 1 · 60% Mandatory Advance</strong>
              <div className="muted" style={{ fontSize: "0.8rem" }}>
                {pay.isAdvancePaid
                  ? "✓ Paid & verified"
                  : pay.isAdvancePending
                  ? "⏳ Pending verification"
                  : "Required to start workshop crafting"}
              </div>
            </div>
            <strong className="num">{formatPKR(totals.advanceAmount)}</strong>
          </div>
          <div className="receipt-milestone-row">
            <div>
              <strong>Stage 2 · 40% Final Balance</strong>
              <div className="muted" style={{ fontSize: "0.8rem" }}>
                {pay.isBalancePaid
                  ? "✓ Paid & verified"
                  : pay.isBalancePending
                  ? "⏳ Pending verification"
                  : "Payable once product is ready"}
              </div>
            </div>
            <strong className="num">{formatPKR(totals.balanceAmount)}</strong>
          </div>
        </div>

        <div className="custom-receipt-totals">
          <div className="summary-row">
            <span>Materials, Machinery &amp; Services</span>
            <span className="num">{formatPKR(totals.itemsSubtotal)}</span>
          </div>
          <div className="summary-row">
            <span>Delivery / Shipping ({cityLabel})</span>
            <span className="num">{totals.shippingCost === 0 ? "Free" : formatPKR(totals.shippingCost)}</span>
          </div>
          {totals.discount > 0 && (
            <div className="summary-row" style={{ color: "var(--success)" }}>
              <span>Workshop Discount</span>
              <span className="num">−{formatPKR(totals.discount)}</span>
            </div>
          )}
          <div className="summary-row summary-total">
            <span>Grand Total</span>
            <span className="num">{formatPKR(totals.grandTotal)}</span>
          </div>
        </div>
      </div>

      {(receipt.receiptNote || plainNotes) && (
        <div className="custom-receipt-notes">
          {receipt.receiptNote && (
            <div>
              <strong>Terms &amp; Warranty:</strong> {receipt.receiptNote}
            </div>
          )}
          {plainNotes && (
            <div style={{ marginTop: receipt.receiptNote ? "0.4rem" : 0 }}>
              <strong>Workshop Note:</strong> {plainNotes}
            </div>
          )}
        </div>
      )}

      <footer className="custom-receipt-foot">
        <span>
          Official Original Receipt · {settings.storeName || "Metal Canvas"} Custom Metalwork Studio
        </span>
        <span>Verified Digital Document — No signature required</span>
      </footer>
    </article>
  );
}

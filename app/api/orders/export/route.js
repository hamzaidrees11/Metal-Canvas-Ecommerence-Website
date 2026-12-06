import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { fail } from "@/lib/api";
import { buildOrderFilterWhere } from "@/lib/sales-report";

export const dynamic = "force-dynamic";

function csvCell(val) {
  let s = String(val ?? "");
  // Prevent CSV formula injection in Excel/Sheets while preserving +92 phone numbers
  if (/^[=@\t\r]/.test(s) || (/^[+-]/.test(s) && !/^\+?\d[\d\s-]+$/.test(s))) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(request) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);

  const url = request?.url ? new URL(request.url) : null;
  const params = url
    ? {
        range: url.searchParams.get("range") || "",
        from: url.searchParams.get("from") || "",
        to: url.searchParams.get("to") || "",
        status: url.searchParams.get("status") || "",
        paymentStatus: url.searchParams.get("paymentStatus") || "",
        paymentMethod: url.searchParams.get("paymentMethod") || "",
        q: url.searchParams.get("q") || "",
      }
    : {};

  const { where, period } = buildOrderFilterWhere(params);

  const orders = await prisma.order.findMany({
    where,
    include: { items: true },
    orderBy: { createdAt: "desc" },
  });

  const headers = [
    "OrderNo",
    "Date",
    "Customer",
    "Phone",
    "Email",
    "Address",
    "City",
    "Province",
    "PaymentMethod",
    "PaymentRef",
    "PaymentStatus",
    "OrderStatus",
    "Courier",
    "TrackingNo",
    "Coupon",
    "DiscountPKR",
    "SubtotalPKR",
    "ShippingPKR",
    "TotalPKR",
    "Items",
    "Notes",
  ];

  const rows = orders.map((o) =>
    [
      o.orderNo,
      new Date(o.createdAt).toISOString(),
      o.name,
      o.phone,
      o.email,
      o.address,
      o.city,
      o.province,
      o.paymentMethod,
      o.paymentRef || "",
      o.paymentStatus,
      o.status,
      o.courier || "",
      o.trackingNo || "",
      o.couponCode || "",
      o.discount,
      o.subtotal,
      o.shipping,
      o.total,
      o.items.map((i) => `${i.name}${i.variantLabel ? ` (${i.variantLabel})` : ""} x${i.quantity}`).join("; "),
      o.notes || "",
    ]
      .map(csvCell)
      .join(",")
  );

  const safeSlug = String(period.filenameSlug || new Date().toISOString().slice(0, 10)).replace(/[^a-z0-9-]/gi, "");
  const csv = [headers.join(","), ...rows].join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="metal-canvas-orders-${safeSlug}.csv"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

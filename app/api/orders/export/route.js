import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { fail } from "@/lib/api";

function csvCell(val) {
  const s = String(val ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

export async function GET() {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);

  const orders = await prisma.order.findMany({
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

  const csv = [headers.join(","), ...rows].join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="metal-canvas-orders-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}

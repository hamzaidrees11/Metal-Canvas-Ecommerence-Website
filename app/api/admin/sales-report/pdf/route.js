import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { fail } from "@/lib/api";
import { getStoreSettings } from "@/lib/settings";
import { buildOrderFilterWhere, summarizeSalesOrders } from "@/lib/sales-report";
import { generateSalesReportPdf } from "@/lib/sales-pdf";

export const dynamic = "force-dynamic";

export async function GET(request) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);

  try {
    const url = new URL(request.url);
    const params = {
      range: url.searchParams.get("range") || "",
      from: url.searchParams.get("from") || "",
      to: url.searchParams.get("to") || "",
      status: url.searchParams.get("status") || "",
      paymentStatus: url.searchParams.get("paymentStatus") || "",
      paymentMethod: url.searchParams.get("paymentMethod") || "",
      q: url.searchParams.get("q") || "",
    };

    const { where, period, filters } = buildOrderFilterWhere(params);

    const [orders, store] = await Promise.all([
      prisma.order.findMany({
        where,
        include: { items: true },
        orderBy: { createdAt: "desc" },
      }),
      getStoreSettings(),
    ]);

    const summary = summarizeSalesOrders(orders);
    const pdfBuffer = generateSalesReportPdf({
      store,
      period,
      filters,
      summary,
      orders,
      generatedAt: new Date(),
    });

    const safeSlug = String(period.filenameSlug || "report").replace(/[^a-z0-9-]/gi, "");
    const filename = `metal-canvas-sales-${safeSlug}.pdf`;

    return new Response(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(pdfBuffer.length),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("[sales-report/pdf] failed:", err);
    return fail("Could not generate sales PDF report.", 500);
  }
}

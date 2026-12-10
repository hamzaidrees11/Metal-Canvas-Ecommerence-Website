import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getStoreSettings } from "@/lib/settings";
import { getSiteContent } from "@/lib/site-content";
import { splitAdminNotesAndReceipt } from "@/lib/custom-receipt";
import CustomReceiptSheet from "@/components/CustomReceiptSheet";
import PrintButton from "@/components/PrintButton";

export const dynamic = "force-dynamic";

export default async function AdminCustomOrderReceiptPage({ params }) {
  const id = parseInt((await params).id, 10);
  if (!Number.isFinite(id)) notFound();

  const [req, settings, content] = await Promise.all([
    prisma.customRequest.findUnique({ where: { id } }),
    getStoreSettings(),
    getSiteContent(),
  ]);
  if (!req) notFound();

  const { receipt } = splitAdminNotesAndReceipt(req.adminNotes);

  return (
    <>
      <div className="admin-head no-print">
        <div>
          <span className="eyebrow">Metal Canvas Original Receipt</span>
          <h1 style={{ marginTop: "0.25rem" }}>{req.requestNo}</h1>
        </div>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <Link href="/admin/custom-orders" className="btn btn-ghost btn-sm">
            ← Back to custom orders
          </Link>
          <a href={`/api/custom-requests/${req.id}/pdf`} className="btn btn-brass btn-sm">
            Download PDF ↓
          </a>
          {receipt && <PrintButton />}
        </div>
      </div>

      {!receipt ? (
        <div className="empty">
          <h3>No itemized receipt created yet</h3>
          <p className="muted">
            Open Custom Designs in Admin, fill in materials, machinery/electricity, service charges, and city shipping
            cost, then click <strong>Save &amp; Send Official Receipt</strong>.
          </p>
          <Link href="/admin/custom-orders" className="btn btn-brass btn-sm">
            Build Official Receipt →
          </Link>
        </div>
      ) : (
        <CustomReceiptSheet
          request={{
            ...req,
            createdAt: req.createdAt.toISOString(),
            updatedAt: req.updatedAt.toISOString(),
          }}
          receipt={receipt}
          settings={settings}
          brand={content.brand}
        />
      )}
    </>
  );
}

import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { CUSTOM_STATUSES, customStatusLabel } from "@/lib/store";
import { getCustomShowcaseItems } from "@/lib/custom-showcase";
import AdminCustomOrdersClient from "@/components/AdminCustomOrdersClient";

export const dynamic = "force-dynamic";

function needsActionFilter(r) {
  return (
    r.status === "NEW" ||
    r.paymentStatus === "PENDING_VERIFICATION" ||
    r.paymentStatus === "BALANCE_PENDING_VERIFICATION" ||
    (r.status === "APPROVED" && r.paymentStatus === "ADVANCE_PAID") ||
    (r.status === "READY_FOR_BALANCE" && r.paymentStatus === "PAID")
  );
}

export default async function AdminCustomOrdersPage({ searchParams }) {
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "";
  const isActionFilter = status === "ACTION_NEEDED";
  const where = !isActionFilter && status && CUSTOM_STATUSES.includes(status) ? { status } : {};

  const [allMeta, rawRequests, showcaseItems] = await Promise.all([
    prisma.customRequest.findMany({
      select: { status: true, paymentStatus: true },
    }),
    prisma.customRequest.findMany({
      where,
      include: { messages: { orderBy: { createdAt: "asc" } } },
      orderBy: { createdAt: "desc" },
    }),
    getCustomShowcaseItems({ publishedOnly: false }),
  ]);

  const requests = isActionFilter ? rawRequests.filter(needsActionFilter) : rawRequests;

  const counts = {
    ALL: allMeta.length,
    ACTION_NEEDED: allMeta.filter(needsActionFilter).length,
  };
  for (const s of CUSTOM_STATUSES) {
    counts[s] = allMeta.filter((r) => r.status === s).length;
  }

  return (
    <>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Bespoke Studio Workshop</span>
          <h1 style={{ marginTop: "0.25rem" }}>Custom Design Orders ({counts.ALL})</h1>
          <p className="muted" style={{ margin: "0.3rem 0 0", fontSize: "0.9rem" }}>
            Manage website &amp; external (Facebook, Instagram, walk-in) custom orders, generate itemized Metal Canvas Original Receipts, verify 60% / 40% payments, and move orders cleanly through each workshop stage.
          </p>
        </div>
        <Link href="/custom-design" className="btn btn-ghost btn-sm" target="_blank">
          View public form ↗
        </Link>
      </div>

      {/* Stage Summary & Quick Filter Bar */}
      <nav className="stage-filter-bar" aria-label="Filter custom orders by stage">
        <Link href="/admin/custom-orders" className={`stage-filter-pill ${!status ? "active" : ""}`}>
          <span>All Orders</span>
          <b>{counts.ALL}</b>
        </Link>
        <Link
          href="/admin/custom-orders?status=ACTION_NEEDED"
          className={`stage-filter-pill is-attention ${isActionFilter ? "active" : ""}`}
        >
          <span>Needs Approval / Action</span>
          <b>{counts.ACTION_NEEDED}</b>
        </Link>
        {CUSTOM_STATUSES.map((s) => (
          <Link
            key={s}
            href={`/admin/custom-orders?status=${s}`}
            className={`stage-filter-pill ${status === s ? "active" : ""}`}
          >
            <span>{customStatusLabel(s)}</span>
            <b>{counts[s] || 0}</b>
          </Link>
        ))}
      </nav>

      <AdminCustomOrdersClient
        key={status || "ALL"}
        initialShowcaseItems={showcaseItems}
        requests={requests.map((r) => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
          updatedAt: r.updatedAt.toISOString(),
          paidAt: r.paidAt ? r.paidAt.toISOString() : null,
          advancePaidAt: r.advancePaidAt ? r.advancePaidAt.toISOString() : null,
          balancePaidAt: r.balancePaidAt ? r.balancePaidAt.toISOString() : null,
          approvedAt: r.approvedAt ? r.approvedAt.toISOString() : null,
          messages: r.messages.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
        }))}
      />
    </>
  );
}

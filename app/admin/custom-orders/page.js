import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { CUSTOM_STATUSES, customStatusLabel } from "@/lib/store";
import AdminCustomOrdersClient from "@/components/AdminCustomOrdersClient";

export const dynamic = "force-dynamic";

export default async function AdminCustomOrdersPage({ searchParams }) {
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "";
  const where = status && CUSTOM_STATUSES.includes(status) ? { status } : {};

  const requests = await prisma.customRequest.findMany({
    where,
    include: { messages: { orderBy: { createdAt: "asc" } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Bespoke Studio Automation</span>
          <h1 style={{ marginTop: "0.25rem" }}>Custom design requests ({requests.length})</h1>
        </div>
        <Link href="/custom-design" className="btn btn-ghost btn-sm" target="_blank">
          View public studio ↗
        </Link>
      </div>

      <form className="admin-filters" method="get" action="/admin/custom-orders">
        <select name="status" className="select inline-select" defaultValue={status}>
          <option value="">All statuses</option>
          {CUSTOM_STATUSES.map((s) => (
            <option key={s} value={s}>
              {customStatusLabel(s)}
            </option>
          ))}
        </select>
        <button type="submit" className="btn btn-sm">
          Filter
        </button>
        {status && (
          <Link href="/admin/custom-orders" className="btn btn-ghost btn-sm">
            Reset
          </Link>
        )}
      </form>

      <AdminCustomOrdersClient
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

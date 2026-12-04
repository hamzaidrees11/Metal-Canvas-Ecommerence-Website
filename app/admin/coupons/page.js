import { prisma } from "@/lib/prisma";
import AdminCouponsClient from "@/components/AdminCouponsClient";

export const dynamic = "force-dynamic";

export default async function AdminCouponsPage() {
  const coupons = await prisma.coupon.findMany({ orderBy: { createdAt: "desc" } });
  return (
    <>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Promotions</span>
          <h1 style={{ marginTop: "0.25rem" }}>Promo codes ({coupons.length})</h1>
        </div>
      </div>
      <AdminCouponsClient
        initialCoupons={coupons.map((c) => ({
          ...c,
          expiresAt: c.expiresAt ? c.expiresAt.toISOString() : null,
          createdAt: c.createdAt.toISOString(),
        }))}
      />
    </>
  );
}

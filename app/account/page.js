import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import { getSiteContent } from "@/lib/site-content";
import { isValidPakPhone } from "@/lib/store";
import LogoutButton from "@/components/LogoutButton";
import AccountProfileForm from "@/components/AccountProfileForm";
import SavedCardsManager from "@/components/SavedCardsManager";
import AccountOrdersClient from "@/components/AccountOrdersClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "My account", robots: { index: false } };

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account");

  const [orders, customRequests, savedCards, settings, content] = await Promise.all([
    prisma.order.findMany({
      where: { userId: user.id },
      include: { items: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.customRequest.findMany({
      where: { OR: [{ userId: user.id }, { email: user.email }] },
      include: { messages: { orderBy: { createdAt: "asc" } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.savedCard.findMany({
      where: { userId: user.id },
      select: { id: true, holderName: true, brand: true, last4: true, expMonth: true, expYear: true, isDefault: true },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    }),
    getStoreSettings(),
    getSiteContent(),
  ]);

  const hasSavedAddress = Boolean(user.address && user.city && user.province && isValidPakPhone(user.phone));

  return (
    <div className="container" style={{ paddingBottom: "3rem" }}>
      <header className="page-head">
        <span className="eyebrow">Account &amp; 1-Click Express Profile</span>
        <h1 style={{ marginTop: "0.5rem" }}>Assalam-o-Alaikum, {user.name.split(" ")[0]}</h1>
      </header>

      <div className="account-grid">
        <aside style={{ display: "grid", gap: "1rem", alignContent: "start" }}>
          <div className="panel" style={{ display: "grid", gap: "0.75rem" }}>
            <h2 style={{ fontSize: "1.25rem", margin: 0 }}>Account</h2>
            <div>
              <strong>{user.name}</strong>
              <div className="muted" style={{ fontSize: "0.9rem" }}>{user.email}</div>
              {user.phone && <div className="muted" style={{ fontSize: "0.9rem" }}>{user.phone}</div>}
            </div>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "0.25rem" }}>
              {user.role === "ADMIN" && (
                <Link href="/admin" className="btn btn-sm" id="account-admin">
                  Admin panel
                </Link>
              )}
              <LogoutButton />
            </div>
          </div>

          <SavedCardsManager initialCards={savedCards} hasSavedAddress={hasSavedAddress} />

          <AccountProfileForm user={user} />
        </aside>

        <AccountOrdersClient
          orders={orders.map((o) => ({
            ...o,
            createdAt: o.createdAt.toISOString(),
            updatedAt: o.updatedAt.toISOString(),
            paidAt: o.paidAt ? o.paidAt.toISOString() : null,
          }))}
          customRequests={customRequests.map((cr) => ({
            ...cr,
            createdAt: cr.createdAt.toISOString(),
            updatedAt: cr.updatedAt.toISOString(),
            paidAt: cr.paidAt ? cr.paidAt.toISOString() : null,
            advancePaidAt: cr.advancePaidAt ? cr.advancePaidAt.toISOString() : null,
            balancePaidAt: cr.balancePaidAt ? cr.balancePaidAt.toISOString() : null,
            approvedAt: cr.approvedAt ? cr.approvedAt.toISOString() : null,
            messages: cr.messages.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
          }))}
          savedCards={savedCards}
          settings={settings}
          brand={content.brand}
          userEmail={user.email}
        />
      </div>
    </div>
  );
}

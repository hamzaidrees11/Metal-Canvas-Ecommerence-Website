import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import { getSiteContent } from "@/lib/site-content";
import TrackOrderClient from "./TrackOrderClient";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Track & Manage Your Order",
  description: "Track ready-made orders and custom design quotes, view live workshop stages, approve proofs, pay online, or message our workshop.",
  alternates: { canonical: "/track" },
};

export default async function TrackPage({ searchParams }) {
  const sp = await searchParams;
  const initialOrderNo = typeof sp.orderNo === "string" ? sp.orderNo.trim() : "";
  const [user, settings, content] = await Promise.all([getCurrentUser(), getStoreSettings(), getSiteContent()]);

  const [savedCards, myCustomRequests] = user
    ? await Promise.all([
        prisma.savedCard.findMany({
          where: { userId: user.id },
          select: { id: true, holderName: true, brand: true, last4: true, expMonth: true, expYear: true, isDefault: true },
          orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
        }),
        prisma.customRequest.findMany({
          where: { OR: [{ userId: user.id }, { email: user.email }] },
          select: {
            requestNo: true,
            itemType: true,
            status: true,
            paymentStatus: true,
            quotedPrice: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
          take: 8,
        }),
      ])
    : [[], []];

  return (
    <div className="container" style={{ maxWidth: 940 }}>
      <header className="page-head">
        <span className="eyebrow">Live Order &amp; Custom Workshop Tracker</span>
        <h1 style={{ marginTop: "0.5rem" }}>Track &amp; manage your order</h1>
        <p className="lead">
          Enter your Order # (<code>MC-...</code>) or Custom Request # (<code>CR-...</code>) and your mobile number or email to see live workshop stages, download your Official Metal Canvas Receipt, pay online, or message our team.
        </p>
      </header>
      <TrackOrderClient
        initialOrderNo={initialOrderNo}
        initialContact={user?.email || ""}
        myCustomRequests={myCustomRequests.map((r) => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
        }))}
        savedCards={savedCards}
        settings={settings}
        brand={content.brand}
        loggedIn={Boolean(user)}
      />
    </div>
  );
}

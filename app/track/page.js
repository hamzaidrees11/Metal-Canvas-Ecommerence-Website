import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import { getSiteContent } from "@/lib/site-content";
import TrackOrderClient from "./TrackOrderClient";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Track & Manage Your Order",
  description: "Track ready-made orders and custom design quotes, approve proofs, pay online, or message our workshop.",
  alternates: { canonical: "/track" },
};

export default async function TrackPage({ searchParams }) {
  const sp = await searchParams;
  const initialOrderNo = typeof sp.orderNo === "string" ? sp.orderNo : "";
  const [user, settings, content] = await Promise.all([getCurrentUser(), getStoreSettings(), getSiteContent()]);
  const savedCards = user
    ? await prisma.savedCard.findMany({
        where: { userId: user.id },
        select: { id: true, holderName: true, brand: true, last4: true, expMonth: true, expYear: true, isDefault: true },
        orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      })
    : [];

  return (
    <div className="container" style={{ maxWidth: 880 }}>
      <header className="page-head">
        <span className="eyebrow">Online Self-Service</span>
        <h1 style={{ marginTop: "0.5rem" }}>Track &amp; manage your order</h1>
        <p className="lead">
          Enter your Order # (<code>MC-...</code>) or Custom Request # (<code>CR-...</code>) and mobile number or email to track delivery, approve custom quotes, pay online, or message our workshop.
        </p>
      </header>
      <TrackOrderClient
        initialOrderNo={initialOrderNo}
        initialContact={user?.email || ""}
        savedCards={savedCards}
        settings={settings}
        brand={content.brand}
        loggedIn={Boolean(user)}
      />
    </div>
  );
}

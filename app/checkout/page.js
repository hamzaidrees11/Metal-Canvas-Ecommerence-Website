import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import { getPaymentGatewayStatus } from "@/lib/card-charge";
import { checkFirstOrderEligibility, getActiveAutoCoupons, getDeviceIdFromCookies } from "@/lib/coupons";
import CheckoutForm from "./CheckoutForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/checkout&reason=checkout");

  const [settings, deviceId, reqHeaders] = await Promise.all([
    getStoreSettings(),
    getDeviceIdFromCookies(),
    headers(),
  ]);
  const xff = reqHeaders.get("x-forwarded-for");
  const clientIp = xff ? xff.split(",")[0].trim() : reqHeaders.get("x-real-ip") || "";

  const [savedCards, elig, autoCoupons] = await Promise.all([
    user
      ? prisma.savedCard.findMany({
          where: { userId: user.id },
          select: { id: true, holderName: true, brand: true, last4: true, expMonth: true, expYear: true, isDefault: true },
          orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
        })
      : Promise.resolve([]),
    checkFirstOrderEligibility(prisma, {
      userId: user?.id ?? null,
      email: user?.email || "",
      phone: user?.phone || "",
      address: user?.address || "",
      city: user?.city || "",
      province: user?.province || "",
      deviceId,
      ip: clientIp,
    }).catch(() => ({ eligible: true })),
    getActiveAutoCoupons(prisma).catch(() => []),
  ]);

  return (
    <div className="container">
      <header className="page-head">
        <span className="eyebrow">Secure Checkout</span>
        <h1 style={{ marginTop: "0.5rem" }}>Checkout</h1>
        <p className="lead">
          {settings.cardPaymentEnabled
            ? "Delivery anywhere in Pakistan. Pay securely with Credit / Debit Card, Cash on Delivery, or Bank Transfer."
            : "Delivery anywhere in Pakistan. Pay securely with Cash on Delivery or Bank Transfer."}
        </p>
      </header>
      <CheckoutForm
        user={
          user
            ? {
                name: user.name,
                email: user.email,
                phone: user.phone || "",
                address: user.address || "",
                city: user.city || "",
                province: user.province || "Punjab",
                postalCode: user.postalCode || "",
              }
            : null
        }
        savedCards={savedCards}
        settings={settings}
        paymentGateway={getPaymentGatewayStatus()}
        initialIsFirstOrder={Boolean(elig?.eligible)}
        autoCoupons={autoCoupons}
      />
    </div>
  );
}

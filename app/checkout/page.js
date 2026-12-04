import { getCurrentUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import CheckoutForm from "./CheckoutForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const [user, settings] = await Promise.all([getCurrentUser(), getStoreSettings()]);
  return (
    <div className="container">
      <header className="page-head">
        <span className="eyebrow">Secure checkout</span>
        <h1 style={{ marginTop: "0.5rem" }}>Checkout</h1>
        <p className="lead">Delivery anywhere in Pakistan. Pay cash on delivery or via JazzCash, Easypaisa or bank transfer.</p>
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
        settings={settings}
      />
    </div>
  );
}

import TrackOrderClient from "./TrackOrderClient";

export const metadata = {
  title: "Track Your Order",
  description: "Check the live status and courier tracking details of your Metal Canvas order.",
};

export default async function TrackPage({ searchParams }) {
  const sp = await searchParams;
  const initialOrderNo = typeof sp.orderNo === "string" ? sp.orderNo : "";
  return (
    <div className="container" style={{ maxWidth: 860 }}>
      <header className="page-head">
        <span className="eyebrow">Order tracking</span>
        <h1 style={{ marginTop: "0.5rem" }}>Track your order</h1>
        <p className="lead">Enter your order number and the mobile number or email used at checkout.</p>
      </header>
      <TrackOrderClient initialOrderNo={initialOrderNo} />
    </div>
  );
}

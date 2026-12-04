import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container" style={{ padding: "5rem 1rem" }}>
      <div className="empty" style={{ maxWidth: 520, margin: "0 auto" }}>
        <span className="eyebrow">404</span>
        <h1 style={{ fontSize: "2.2rem" }}>Page not found</h1>
        <p className="muted">That piece or page may have moved. Browse the full collection instead.</p>
        <div style={{ display: "flex", gap: "0.75rem", marginTop: "0.5rem" }}>
          <Link href="/" className="btn btn-sm">
            Go home
          </Link>
          <Link href="/shop" className="btn btn-ghost btn-sm">
            Shop all
          </Link>
        </div>
      </div>
    </div>
  );
}

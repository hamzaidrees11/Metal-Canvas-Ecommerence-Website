export default function Loading() {
  return (
    <div className="container" style={{ padding: "3rem 0" }} aria-busy="true" aria-label="Loading page">
      <div className="skeleton skeleton-title" />
      <div className="skeleton skeleton-line" style={{ width: "55%", marginBottom: "2rem" }} />
      <div className="product-grid">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="skeleton-card">
            <div className="skeleton skeleton-img" />
            <div className="skeleton skeleton-line" style={{ width: "75%", marginTop: "0.85rem" }} />
            <div className="skeleton skeleton-line" style={{ width: "40%" }} />
          </div>
        ))}
      </div>
    </div>
  );
}

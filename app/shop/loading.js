export default function ShopLoading() {
  return (
    <div className="container" style={{ padding: "2.5rem 0" }} aria-busy="true" aria-label="Loading shop catalog">
      <div className="skeleton skeleton-title" />
      <div className="skeleton skeleton-line" style={{ width: "48%", marginBottom: "2rem" }} />
      <div className="product-grid">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <div key={n} className="skeleton-card">
            <div className="skeleton skeleton-img" />
            <div className="skeleton skeleton-line" style={{ width: "80%", marginTop: "0.85rem" }} />
            <div className="skeleton skeleton-line" style={{ width: "45%" }} />
          </div>
        ))}
      </div>
    </div>
  );
}

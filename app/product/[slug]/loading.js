export default function ProductLoading() {
  return (
    <div className="container" aria-busy="true" aria-label="Loading product details">
      <div className="pdp">
        <div className="pdp-gallery">
          <div className="skeleton" style={{ width: "100%", aspectRatio: "1", borderRadius: "var(--radius)" }} />
        </div>
        <div style={{ display: "grid", gap: "0.9rem", alignContent: "start" }}>
          <div className="skeleton skeleton-line" style={{ width: "36%" }} />
          <div className="skeleton skeleton-title" style={{ width: "80%" }} />
          <div className="skeleton skeleton-line" style={{ width: "28%", height: "24px" }} />
          <div className="skeleton skeleton-line" style={{ width: "92%" }} />
          <div className="skeleton skeleton-line" style={{ width: "86%" }} />
          <div className="skeleton skeleton-line" style={{ width: "68%" }} />
          <div className="skeleton" style={{ width: "100%", height: "52px", marginTop: "0.75rem" }} />
        </div>
      </div>
    </div>
  );
}

"use client";

export default function GlobalError({ reset }) {
  return (
    <html lang="en-PK">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#f6f2eb", color: "#1c1917", margin: 0, padding: "3rem 1rem" }}>
        <div style={{ maxWidth: 520, margin: "0 auto", background: "#fff", border: "1px solid #ddd6cb", borderRadius: 12, padding: "2rem", textAlign: "center" }}>
          <p style={{ textTransform: "uppercase", letterSpacing: "0.14em", fontSize: 12, color: "#9a6b24", margin: 0 }}>Metal Canvas</p>
          <h1 style={{ margin: "0.5rem 0" }}>Page temporarily unavailable</h1>
          <p style={{ color: "#57534e" }}>A brief connection error occurred. Click below to reload safely.</p>
          <button
            type="button"
            onClick={() => reset()}
            style={{ background: "#b8893a", color: "#fff", border: 0, padding: "0.75rem 1.4rem", borderRadius: 8, fontWeight: 600, cursor: "pointer" }}
          >
            Reload page
          </button>
        </div>
      </body>
    </html>
  );
}

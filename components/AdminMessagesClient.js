"use client";

import { useRouter } from "next/navigation";

export default function AdminMessagesClient({ messages }) {
  const router = useRouter();

  async function toggleRead(m) {
    await fetch(`/api/contact/${m.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ read: !m.read }),
    });
    router.refresh();
  }

  async function remove(m) {
    if (!confirm("Delete this inquiry?")) return;
    await fetch(`/api/contact/${m.id}`, { method: "DELETE" });
    router.refresh();
  }

  if (messages.length === 0) {
    return (
      <div className="empty">
        <h3>No inquiries yet</h3>
        <p className="muted">Messages and custom quote requests from the Contact page will appear here.</p>
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      {messages.map((m) => (
        <article className="order-card" key={m.id} style={{ borderLeft: m.read ? undefined : "4px solid var(--brass)" }}>
          <div className="order-card-head">
            <div>
              <strong>{m.subject}</strong>{" "}
              {!m.read && <span className="badge badge-PENDING">NEW</span>}
              <div className="muted" style={{ fontSize: "0.82rem" }}>
                {m.name} · {m.email}
                {m.phone ? ` · ${m.phone}` : ""} ·{" "}
                {new Date(m.createdAt).toLocaleString("en-PK", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
              </div>
            </div>
            <div className="row-actions">
              <a href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.subject}`)}`} className="btn btn-ghost btn-sm">
                Email
              </a>
              {m.phone && (
                <a
                  href={`https://wa.me/${m.phone.replace(/[^\d]/g, "").replace(/^0/, "92")}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-ghost btn-sm"
                >
                  WhatsApp
                </a>
              )}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleRead(m)}>
                {m.read ? "Mark unread" : "Mark read"}
              </button>
              <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(m)}>
                Delete
              </button>
            </div>
          </div>
          <div className="order-card-body">
            <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{m.message}</p>
          </div>
        </article>
      ))}
    </div>
  );
}

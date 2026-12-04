"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

function MessageRow({ m }) {
  const router = useRouter();
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [statusNote, setStatusNote] = useState("");

  async function toggleRead() {
    await fetch(`/api/contact/${m.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ read: !m.read }),
    });
    router.refresh();
  }

  async function sendReply(e) {
    e.preventDefault();
    if (!replyText.trim()) return;
    setSending(true);
    setStatusNote("");
    try {
      const res = await fetch(`/api/contact/${m.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reply: replyText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusNote(data.error || "Could not send reply.");
        return;
      }
      setReplyText("");
      setReplyOpen(false);
      setStatusNote(
        data.mailResult?.sent
          ? `Reply emailed to ${m.email} via live SMTP ✓`
          : `Reply saved (${data.mailResult?.error || "configure SMTP in Heroku to email live"}).`
      );
      router.refresh();
    } finally {
      setSending(false);
    }
  }

  async function remove() {
    if (!confirm("Delete this inquiry?")) return;
    await fetch(`/api/contact/${m.id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <article className="order-card" style={{ borderLeft: m.read ? undefined : "4px solid var(--brass)" }}>
      <div className="order-card-head">
        <div>
          <strong>{m.subject}</strong>{" "}
          {!m.read && <span className="badge badge-PENDING">NEW</span>}
          {m.repliedAt && <span className="badge badge-PAID" style={{ marginLeft: "0.35rem" }}>REPLIED</span>}
          <div className="muted" style={{ fontSize: "0.82rem" }}>
            {m.name} · {m.email}
            {m.phone ? ` · ${m.phone}` : ""} ·{" "}
            {new Date(m.createdAt).toLocaleString("en-PK", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
          </div>
        </div>
        <div className="row-actions">
          <button type="button" className="btn btn-brass btn-sm" onClick={() => setReplyOpen((v) => !v)}>
            {replyOpen ? "Close reply" : "Reply by Email"}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={toggleRead}>
            {m.read ? "Mark unread" : "Mark read"}
          </button>
          <button type="button" className="btn btn-danger btn-sm" onClick={remove}>
            Delete
          </button>
        </div>
      </div>

      <div className="order-card-body">
        <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{m.message}</p>

        {m.adminReply && (
          <div className="alert alert-success" style={{ marginTop: "0.5rem" }}>
            <strong>Your reply ({m.repliedAt ? new Date(m.repliedAt).toLocaleDateString("en-PK") : "sent"}):</strong>
            <div style={{ whiteSpace: "pre-wrap", marginTop: "0.2rem" }}>{m.adminReply}</div>
          </div>
        )}

        {statusNote && <div className="demo-box" style={{ fontSize: "0.84rem" }}>{statusNote}</div>}

        {replyOpen && (
          <form onSubmit={sendReply} style={{ display: "grid", gap: "0.6rem", paddingTop: "0.75rem", borderTop: "1px solid var(--line)" }}>
            <textarea
              className="textarea"
              rows={3}
              required
              placeholder={`Write your reply to ${m.name} (${m.email}) — emailed directly from the website…`}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
            />
            <div>
              <button type="submit" className="btn btn-brass btn-sm" disabled={sending}>
                {sending ? "Sending email…" : `Send Email Reply to ${m.email}`}
              </button>
            </div>
          </form>
        )}
      </div>
    </article>
  );
}

export default function AdminMessagesClient({ messages }) {
  if (messages.length === 0) {
    return (
      <div className="empty">
        <h3>No inquiries yet</h3>
        <p className="muted">Customer messages from the Contact page appear here so you can reply by email right inside Admin.</p>
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      {messages.map((m) => (
        <MessageRow key={m.id} m={m} />
      ))}
    </div>
  );
}

import { prisma } from "@/lib/prisma";
import AdminMessagesClient from "@/components/AdminMessagesClient";

export const dynamic = "force-dynamic";

export default async function AdminMessagesPage() {
  const messages = await prisma.contactMessage.findMany({ orderBy: { createdAt: "desc" } });
  const unread = messages.filter((m) => !m.read).length;

  return (
    <>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Inbox</span>
          <h1 style={{ marginTop: "0.25rem" }}>
            Inquiries ({messages.length}{unread > 0 ? ` · ${unread} unread` : ""})
          </h1>
        </div>
      </div>
      <AdminMessagesClient
        messages={messages.map((m) => ({
          ...m,
          createdAt: m.createdAt.toISOString(),
          repliedAt: m.repliedAt ? m.repliedAt.toISOString() : null,
        }))}
      />
    </>
  );
}

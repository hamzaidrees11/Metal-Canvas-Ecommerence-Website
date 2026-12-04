import { prisma } from "@/lib/prisma";
import { formatPKR } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function AdminCustomersPage() {
  const users = await prisma.user.findMany({
    where: { role: "USER" },
    include: {
      orders: { select: { total: true, status: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Accounts</span>
          <h1 style={{ marginTop: "0.25rem" }}>Customers ({users.length})</h1>
        </div>
      </div>

      {users.length === 0 ? (
        <div className="empty">
          <h3>No registered customers yet</h3>
          <p className="muted">Customer accounts will appear here when buyers sign up.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Phone</th>
                <th>City</th>
                <th>Orders</th>
                <th>Total spent</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const validOrders = u.orders.filter((o) => o.status !== "CANCELLED");
                const spent = validOrders.reduce((s, o) => s + o.total, 0);
                return (
                  <tr key={u.id}>
                    <td>
                      <strong>{u.name}</strong>
                      <div className="muted" style={{ fontSize: "0.8rem" }}>{u.email}</div>
                    </td>
                    <td>{u.phone || "—"}</td>
                    <td>{u.city || "—"}</td>
                    <td>{u.orders.length}</td>
                    <td className="num"><strong>{formatPKR(spent)}</strong></td>
                    <td className="muted" style={{ fontSize: "0.84rem" }}>
                      {new Date(u.createdAt).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

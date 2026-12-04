import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import AdminNav from "@/components/AdminNav";

export const metadata = { title: "Admin", robots: { index: false } };

export default async function AdminLayout({ children }) {
  const admin = await requireAdmin();
  if (!admin) redirect("/login?next=/admin");

  return (
    <div className="admin-shell">
      <aside className="admin-side">
        <h2>Metal Canvas Admin</h2>
        <AdminNav />
      </aside>
      <div className="admin-main">{children}</div>
    </div>
  );
}

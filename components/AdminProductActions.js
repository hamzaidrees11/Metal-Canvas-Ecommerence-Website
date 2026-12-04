"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function AdminProductActions({ id, name }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (!confirm(`Delete or archive “${name}”?`)) return;
    setBusy(true);
    const res = await fetch(`/api/products/${id}`, { method: "DELETE" });
    setBusy(false);
    if (res.ok) router.refresh();
  }

  return (
    <div className="row-actions">
      <Link href={`/admin/products/${id}`} className="btn btn-ghost btn-sm" id={`edit-product-${id}`}>
        Edit
      </Link>
      <button type="button" className="btn btn-danger btn-sm" onClick={remove} disabled={busy} id={`delete-product-${id}`}>
        {busy ? "…" : "Delete"}
      </button>
    </div>
  );
}

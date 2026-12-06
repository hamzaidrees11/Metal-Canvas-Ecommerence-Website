"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { fetchJson } from "@/lib/fetch-safe";

export default function AdminProductActions({ id, name, active = true }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (!active) {
      if (
        !confirm(
          `Permanently delete archived product “${name}”?\n\nThis will completely remove it from the database and cannot be undone.`
        )
      ) {
        return;
      }
      setBusy(true);
      const { ok, error } = await fetchJson(`/api/products/${id}?force=1`, { method: "DELETE" });
      setBusy(false);
      if (!ok) {
        alert(error || "Could not delete product.");
        return;
      }
      router.refresh();
      return;
    }

    if (!confirm(`Delete “${name}”?`)) return;
    setBusy(true);
    const { ok, data, error } = await fetchJson(`/api/products/${id}`, { method: "DELETE" });
    setBusy(false);
    if (!ok) {
      alert(error || "Could not delete product.");
      return;
    }
    if (data?.archived) {
      const forceDelete = confirm(
        `“${name}” appeared in past orders so it was marked as Archived.\n\nClick OK to delete it permanently anyway, or Cancel to keep it Archived.`
      );
      if (forceDelete) {
        setBusy(true);
        const forced = await fetchJson(`/api/products/${id}?force=1`, { method: "DELETE" });
        setBusy(false);
        if (!forced.ok) alert(forced.error || "Could not permanently delete product.");
      }
    }
    router.refresh();
  }

  return (
    <div className="row-actions">
      <Link href={`/admin/products/${id}`} className="btn btn-ghost btn-sm" id={`edit-product-${id}`}>
        Edit
      </Link>
      <button type="button" className="btn btn-danger btn-sm" onClick={remove} disabled={busy} id={`delete-product-${id}`}>
        {busy ? "…" : active ? "Delete" : "Delete Permanently"}
      </button>
    </div>
  );
}

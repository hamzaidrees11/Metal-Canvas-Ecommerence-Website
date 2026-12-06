"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { fetchJson } from "@/lib/fetch-safe";

export default function AdminSalesResetButton({ totalOrders = 0, archivedProductCount = 0 }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleteArchived, setDeleteArchived] = useState(archivedProductCount > 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (ev) => {
      if (ev.key === "Escape" && !busy) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, busy]);

  async function handleReset(e) {
    e.preventDefault();
    if (busy) return;
    setError("");
    if (confirmText.trim().toUpperCase() !== "RESET SALES") {
      setError('Type RESET SALES in the confirmation box to proceed.');
      return;
    }
    setBusy(true);
    const { ok, data, error: reqErr } = await fetchJson("/api/admin/sales-reset", {
      method: "POST",
      body: JSON.stringify({
        confirm: "RESET SALES",
        deleteArchivedProducts: deleteArchived,
      }),
    });
    setBusy(false);
    if (!ok) {
      setError(reqErr || "Could not reset sales records.");
      return;
    }
    setOpen(false);
    setConfirmText("");
    setNotice(
      `Sales reset to Rs 0 (${data?.clearedOrders ?? 0} order(s) cleared` +
        (data?.deletedArchivedProducts ? `, ${data.deletedArchivedProducts} archived product(s) deleted` : "") +
        `).`
    );
    router.refresh();
  }

  if (totalOrders <= 0 && archivedProductCount <= 0 && !notice) return null;

  return (
    <>
      {notice && (
        <div className="alert alert-success" role="status" style={{ width: "100%" }}>
          {notice}
        </div>
      )}

      {(totalOrders > 0 || archivedProductCount > 0) && (
        <button
          type="button"
          className="btn btn-danger btn-sm"
          id="admin-reset-sales-btn"
          onClick={() => {
            setError("");
            setConfirmText("");
            setDeleteArchived(archivedProductCount > 0);
            setOpen(true);
          }}
        >
          Reset Sales to 0
        </button>
      )}

      {open && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-sales-title"
          onClick={() => !busy && setOpen(false)}
        >
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem" }}>
              <h2 id="reset-sales-title" style={{ margin: 0, fontSize: "1.25rem" }}>
                Reset All Sales Records to Zero
              </h2>
              <button
                type="button"
                className="icon-btn"
                onClick={() => !busy && setOpen(false)}
                aria-label="Close dialog"
              >
                ✕
              </button>
            </div>

            <p className="muted" style={{ margin: "0.65rem 0 0", fontSize: "0.9rem" }}>
              This permanently deletes all <strong>{totalOrders}</strong> previous order(s), resets revenue, units sold,
              and coupon usage counters to <strong>0</strong>, and cannot be undone.
            </p>

            <form onSubmit={handleReset} style={{ display: "grid", gap: "0.85rem", marginTop: "1rem" }}>
              {archivedProductCount > 0 && (
                <label className="checkbox" style={{ fontSize: "0.9rem" }}>
                  <input
                    id="reset-sales-delete-archived"
                    type="checkbox"
                    checked={deleteArchived}
                    onChange={(e) => setDeleteArchived(e.target.checked)}
                    disabled={busy}
                  />
                  Also permanently delete {archivedProductCount} archived product(s)
                </label>
              )}

              <div className="field">
                <label htmlFor="reset-sales-confirm-input">
                  Type <strong>RESET SALES</strong> to confirm
                </label>
                <input
                  id="reset-sales-confirm-input"
                  className="input"
                  placeholder="RESET SALES"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  disabled={busy}
                  autoFocus
                />
              </div>

              {error && (
                <div className="alert alert-error" role="alert">
                  {error}
                </div>
              )}

              <div style={{ display: "flex", gap: "0.6rem", justifyContent: "flex-end", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setOpen(false)}
                  disabled={busy}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-danger btn-sm"
                  id="reset-sales-confirm-submit"
                  disabled={busy || confirmText.trim().toUpperCase() !== "RESET SALES"}
                >
                  {busy ? "Resetting…" : "Confirm Reset to 0"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

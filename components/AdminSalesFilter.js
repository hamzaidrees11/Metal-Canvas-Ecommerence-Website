"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { buildReportQueryString } from "@/lib/sales-report";
import { DownloadIcon } from "./Icons";

const PRESETS = [
  { id: "lifetime", label: "Lifetime" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "year", label: "Year" },
  { id: "custom", label: "Custom Date" },
];

export default function AdminSalesFilter({
  basePath = "/admin",
  range = "lifetime",
  from = "",
  to = "",
  periodLabel = "Lifetime (All Time)",
  extraFilters = {},
}) {
  const router = useRouter();
  const [showCustom, setShowCustom] = useState(range === "custom");
  const [draftFrom, setDraftFrom] = useState(from || "");
  const [draftTo, setDraftTo] = useState(to || "");
  const [error, setError] = useState("");

  function buildUrl(path, overrides = {}) {
    const qs = buildReportQueryString({
      ...extraFilters,
      range,
      from,
      to,
      ...overrides,
    });
    return qs ? `${path}?${qs}` : path;
  }

  function selectPreset(presetId) {
    setError("");
    if (presetId === "custom") {
      setShowCustom(true);
      return;
    }
    setShowCustom(false);
    router.push(buildUrl(basePath, { range: presetId, from: "", to: "" }));
  }

  function applyCustomDates(e) {
    e.preventDefault();
    if (!draftFrom && !draftTo) {
      setError("Please select at least a Start or End date.");
      return;
    }
    setError("");
    let finalFrom = draftFrom;
    let finalTo = draftTo;
    if (finalFrom && finalTo && finalFrom > finalTo) {
      [finalFrom, finalTo] = [finalTo, finalFrom];
      setDraftFrom(finalFrom);
      setDraftTo(finalTo);
    }
    router.push(buildUrl(basePath, { range: "custom", from: finalFrom, to: finalTo }));
  }

  const exportOverrides =
    showCustom && (draftFrom || draftTo)
      ? { range: "custom", from: draftFrom, to: draftTo }
      : { range, from, to };

  const pdfHref = buildUrl("/api/admin/sales-report/pdf", exportOverrides);
  const csvHref = buildUrl("/api/orders/export", exportOverrides);

  return (
    <section className="sales-filter-bar" aria-label="Sales date range filter and export">
      <div className="sales-filter-top">
        <div className="sales-preset-group">
          <div className="sales-preset-pills" role="group" aria-label="Date range presets">
            {PRESETS.map((p) => {
              const isActive = p.id === "custom" ? showCustom || range === "custom" : !showCustom && range === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  id={`sales-range-${p.id}`}
                  className={`sales-preset-btn ${isActive ? "active" : ""}`}
                  aria-pressed={isActive}
                  onClick={() => selectPreset(p.id)}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <span className="sales-period-note">
            Showing: <strong>{periodLabel}</strong>
          </span>
        </div>

        <div className="sales-export-actions">
          <a
            href={pdfHref}
            download
            className="btn btn-brass btn-sm"
            id="admin-download-pdf"
          >
            <DownloadIcon size={15} /> Download PDF
          </a>
          <a
            href={csvHref}
            download
            className="btn btn-ghost btn-sm"
            id="admin-download-csv"
          >
            <DownloadIcon size={15} /> CSV
          </a>
        </div>
      </div>

      {showCustom && (
        <form className="sales-custom-dates" onSubmit={applyCustomDates}>
          <div className="sales-date-field">
            <label htmlFor="sales-from-date">From date</label>
            <input
              id="sales-from-date"
              name="from"
              type="date"
              className="input"
              value={draftFrom}
              onChange={(e) => setDraftFrom(e.target.value)}
            />
          </div>
          <div className="sales-date-field">
            <label htmlFor="sales-to-date">To date</label>
            <input
              id="sales-to-date"
              name="to"
              type="date"
              className="input"
              value={draftTo}
              onChange={(e) => setDraftTo(e.target.value)}
            />
          </div>
          <div className="sales-custom-btns">
            <button type="submit" className="btn btn-sm" id="sales-apply-custom">
              Apply range
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setDraftFrom("");
                setDraftTo("");
                setShowCustom(false);
                setError("");
                router.push(buildUrl(basePath, { range: "lifetime", from: "", to: "" }));
              }}
            >
              Reset
            </button>
          </div>
          {error && <p className="sales-date-error" role="alert">{error}</p>}
        </form>
      )}
    </section>
  );
}

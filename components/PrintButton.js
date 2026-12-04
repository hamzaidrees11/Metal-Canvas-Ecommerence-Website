"use client";

import { PrinterIcon } from "./Icons";

export default function PrintButton() {
  return (
    <button type="button" className="btn btn-brass btn-sm" onClick={() => window.print()}>
      <PrinterIcon size={16} /> Print / Save PDF
    </button>
  );
}

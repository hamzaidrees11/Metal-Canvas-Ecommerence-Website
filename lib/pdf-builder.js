// Zero-dependency ISO 32000-1 (PDF 1.4) document builder using standard Type1 Helvetica fonts
// and FlateDecode stream compression. Safe in Next.js Turbopack, Heroku, and Node.js runtimes
// with no filesystem font lookups or native binary dependencies.

import zlib from "node:zlib";

export const A4_WIDTH = 595.28;
export const A4_HEIGHT = 841.89;

// Standard Adobe AFM glyph widths (in 1/1000 em) for Helvetica Regular (ASCII 32..126)
const HELVETICA_WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

// Standard Adobe AFM glyph widths (in 1/1000 em) for Helvetica Bold (ASCII 32..126)
const HELVETICA_BOLD_WIDTHS = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
  333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
  611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];

/** Converts arbitrary strings to clean WinAnsi/ASCII-safe text so PDF viewers never render mojibake. */
export function sanitizePdfText(value) {
  return String(value ?? "")
    .replace(/[\u2014\u2013\u2212]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/[\u2022\u00B7]/g, "-")
    .replace(/\u2713|\u2714/g, "OK")
    .replace(/\u00A0/g, " ")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function escapePdfLiteral(str) {
  return str.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function fmtNum(n) {
  return Number(n).toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
}

function fmtRgb(rgb) {
  return `${fmtNum(rgb[0])} ${fmtNum(rgb[1])} ${fmtNum(rgb[2])}`;
}

export function measurePdfText(text, fontSize = 10, bold = false) {
  const clean = sanitizePdfText(text);
  const table = bold ? HELVETICA_BOLD_WIDTHS : HELVETICA_WIDTHS;
  let units = 0;
  for (let i = 0; i < clean.length; i += 1) {
    const code = clean.charCodeAt(i);
    const idx = code - 32;
    units += idx >= 0 && idx < table.length ? table[idx] : 556;
  }
  return (units / 1000) * fontSize;
}

export function truncatePdfText(text, maxWidth, fontSize = 10, bold = false) {
  const clean = sanitizePdfText(text);
  if (!maxWidth || measurePdfText(clean, fontSize, bold) <= maxWidth) return clean;
  const ell = "...";
  const ellW = measurePdfText(ell, fontSize, bold);
  if (maxWidth <= ellW) return "";
  let out = "";
  for (let i = 0; i < clean.length; i += 1) {
    const next = out + clean[i];
    if (measurePdfText(next, fontSize, bold) + ellW > maxWidth) break;
    out = next;
  }
  return `${out.trimEnd()}${ell}`;
}

export function wrapPdfText(text, maxWidth, fontSize = 10, bold = false, maxLines = 2) {
  const clean = sanitizePdfText(text);
  if (!clean) return [""];
  if (!maxWidth || measurePdfText(clean, fontSize, bold) <= maxWidth) return [clean];

  const words = clean.split(" ");
  const lines = [];
  let current = "";

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (measurePdfText(candidate, fontSize, bold) <= maxWidth) {
      current = candidate;
    } else if (!current) {
      lines.push(truncatePdfText(word, maxWidth, fontSize, bold));
      if (lines.length >= maxLines) return lines;
    } else {
      lines.push(current);
      if (lines.length >= maxLines - 1) {
        const rest = words.slice(i).join(" ");
        lines.push(truncatePdfText(rest, maxWidth, fontSize, bold));
        return lines;
      }
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

function pdfDateString(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const p = (n) => String(n).padStart(2, "0");
  return `D:${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(
    d.getUTCMinutes()
  )}${p(d.getUTCSeconds())}Z`;
}

export class PdfDocument {
  constructor({
    width = A4_WIDTH,
    height = A4_HEIGHT,
    title = "Document",
    author = "Metal Canvas",
    creator = "Metal Canvas Official Documents",
  } = {}) {
    this.width = width;
    this.height = height;
    this.title = sanitizePdfText(title);
    this.author = sanitizePdfText(author);
    this.creator = sanitizePdfText(creator);
    this.pages = [];
    this.currentPageIndex = -1;
  }

  newPage() {
    this.pages.push([]);
    this.currentPageIndex = this.pages.length - 1;
    return this.currentPageIndex;
  }

  setPage(index) {
    this.currentPageIndex = index;
  }

  _ops() {
    if (this.currentPageIndex < 0) this.newPage();
    return this.pages[this.currentPageIndex];
  }

  _pdfY(yTop) {
    return this.height - yTop;
  }

  rect(x, yTop, w, h, { fill = null, stroke = null, lineWidth = 0.75 } = {}) {
    const ops = this._ops();
    const yBottom = this._pdfY(yTop + h);
    ops.push("q");
    if (fill) ops.push(`${fmtRgb(fill)} rg`);
    if (stroke) {
      ops.push(`${fmtRgb(stroke)} RG`);
      ops.push(`${fmtNum(lineWidth)} w`);
    }
    ops.push(`${fmtNum(x)} ${fmtNum(yBottom)} ${fmtNum(w)} ${fmtNum(h)} re`);
    if (fill && stroke) ops.push("B");
    else if (fill) ops.push("f");
    else if (stroke) ops.push("S");
    ops.push("Q");
  }

  line(x1, y1Top, x2, y2Top, { color = [0.85, 0.83, 0.79], lineWidth = 0.6 } = {}) {
    const ops = this._ops();
    ops.push("q");
    ops.push(`${fmtRgb(color)} RG`);
    ops.push(`${fmtNum(lineWidth)} w`);
    ops.push(`${fmtNum(x1)} ${fmtNum(this._pdfY(y1Top))} m ${fmtNum(x2)} ${fmtNum(this._pdfY(y2Top))} l S`);
    ops.push("Q");
  }

  text(rawText, x, yTop, { size = 10, bold = false, color = [0.09, 0.09, 0.08], align = "left", maxWidth = null } = {}) {
    const str = maxWidth ? truncatePdfText(rawText, maxWidth, size, bold) : sanitizePdfText(rawText);
    if (!str) return;
    let drawX = x;
    if (align === "right") {
      drawX = x - measurePdfText(str, size, bold);
    } else if (align === "center") {
      drawX = x - measurePdfText(str, size, bold) / 2;
    }
    const baselineY = this._pdfY(yTop + size * 0.82);
    const fontRef = bold ? "/F2" : "/F1";
    const ops = this._ops();
    ops.push("BT");
    ops.push(`${fontRef} ${fmtNum(size)} Tf`);
    ops.push(`${fmtRgb(color)} rg`);
    ops.push(`1 0 0 1 ${fmtNum(drawX)} ${fmtNum(baselineY)} Tm`);
    ops.push(`(${escapePdfLiteral(str)}) Tj`);
    ops.push("ET");
  }

  /** Renders final ISO 32000-1 PDF Buffer with exact xref byte offsets and FlateDecode page streams. */
  finalize({ createdAt = new Date() } = {}) {
    if (this.pages.length === 0) this.newPage();

    // Object ID layout:
    // 1 = Catalog, 2 = Pages, 3 = Helvetica, 4 = Helvetica-Bold, 5 = Info
    // For each page i: contentObj = 6 + i*2, pageObj = 7 + i*2
    const pageCount = this.pages.length;
    const totalObjects = 5 + pageCount * 2;
    const pageObjIds = [];
    for (let i = 0; i < pageCount; i += 1) {
      pageObjIds.push(7 + i * 2);
    }

    const objects = new Map();
    objects.set(1, Buffer.from(`<< /Type /Catalog /Pages 2 0 R >>`, "latin1"));
    objects.set(
      2,
      Buffer.from(
        `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageCount} >>`,
        "latin1"
      )
    );
    objects.set(
      3,
      Buffer.from(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`, "latin1")
    );
    objects.set(
      4,
      Buffer.from(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`, "latin1")
    );
    objects.set(
      5,
      Buffer.from(
        `<< /Title (${escapePdfLiteral(this.title)}) /Author (${escapePdfLiteral(
          this.author
        )}) /Creator (${escapePdfLiteral(this.creator)}) /CreationDate (${pdfDateString(createdAt)}) >>`,
        "latin1"
      )
    );

    for (let i = 0; i < pageCount; i += 1) {
      const contentObjId = 6 + i * 2;
      const pageObjId = 7 + i * 2;
      const rawStream = this.pages[i].join("\n");
      const compressed = zlib.deflateSync(Buffer.from(rawStream, "latin1"));
      const streamObj = Buffer.concat([
        Buffer.from(`<< /Length ${compressed.length} /Filter /FlateDecode >>\nstream\n`, "latin1"),
        compressed,
        Buffer.from(`\nendstream`, "latin1"),
      ]);
      objects.set(contentObjId, streamObj);
      objects.set(
        pageObjId,
        Buffer.from(
          `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmtNum(this.width)} ${fmtNum(
            this.height
          )}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>`,
          "latin1"
        )
      );
    }

    const chunks = [];
    const header = Buffer.from([
      0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, // %PDF-1.4\n
      0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a, // binary comment marker
    ]);
    chunks.push(header);
    let offset = header.length;

    const offsets = new Array(totalObjects + 1).fill(0);
    for (let id = 1; id <= totalObjects; id += 1) {
      offsets[id] = offset;
      const head = Buffer.from(`${id} 0 obj\n`, "latin1");
      const body = objects.get(id);
      const tail = Buffer.from(`\nendobj\n`, "latin1");
      chunks.push(head, body, tail);
      offset += head.length + body.length + tail.length;
    }

    const xrefOffset = offset;
    const xrefLines = [`xref\n`, `0 ${totalObjects + 1}\n`, `0000000000 65535 f \n`];
    for (let id = 1; id <= totalObjects; id += 1) {
      xrefLines.push(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
    }
    const trailer = `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
    chunks.push(Buffer.from(xrefLines.join("") + trailer, "latin1"));

    return Buffer.concat(chunks);
  }
}

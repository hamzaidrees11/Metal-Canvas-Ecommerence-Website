// Pure, XSS-safe structured product description parser, auto-formatter & plain-text stripper.
// Supports headings, bullet lists, checkmark feature lists, numbered lists, two-column specs,
// highlight callout notes, dividers, and inline **bold** / *italic* — without raw HTML.

export const PRODUCT_DESCRIPTION_TEMPLATE = `Elevate your space with this handcrafted Metal Canvas piece — precision-welded in Lahore for lasting durability and clean architectural style.

## Key Features
✓ **Heavy-Duty Steel:** Precision-welded mild steel frame with rust-resistant powder coat
✓ **Ready to Mount:** Arrives fully fabricated with clean wall-mounting points
✓ **Space-Saving Design:** Ideal for living rooms, bedrooms, offices, and entryways

## Specifications
Material: Heavy-Duty Mild Steel + Laminated Wood
Finish: Matte Black Powder Coat
Dimensions: 12 × 12 × 18 inches
Weight Capacity: Up to 8 kg

## Package Includes
- 1 × Handcrafted Metal Piece
- Wall mounting anchors & hardware

> Handcrafted in our Lahore workshop — backed by our 1-year finish warranty.`;

const SPEC_LINE_RE = /^([A-Za-z0-9][A-Za-z0-9 /&().-]{1,36}):\s+(.+)$/;
const HEADING_RE = /^#{1,3}\s+(.+)$/;
const CHECKLIST_RE = /^(?:✓|✔|\[x\]|\+)\s+(.+)$/i;
const BULLET_RE = /^(?:-|•|\*(?!\*))\s+(.+)$/;
const ORDERED_RE = /^\d+[.)]\s+(.+)$/;
const CALLOUT_RE = /^>\s+(.+)$/;
const DIVIDER_RE = /^(?:---|___|\*\*\*)$/;

function isSpecLine(line) {
  const m = SPEC_LINE_RE.exec(line);
  if (!m) return null;
  const label = m[1].trim();
  const value = m[2].trim();
  if (!label || !value) return null;
  if (/^https?$/i.test(label) || /^mailto$/i.test(label)) return null;
  return { label, value };
}

/**
 * Parses a structured product description string into safe, typed AST blocks for React rendering.
 * Never produces HTML strings — zero XSS surface.
 */
export function parseProductDescription(raw) {
  const input = String(raw || "").replace(/\r\n?/g, "\n").trim();
  if (!input) return [];

  const lines = input.split("\n");
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (DIVIDER_RE.test(trimmed)) {
      blocks.push({ type: "divider" });
      i += 1;
      continue;
    }

    const headingMatch = HEADING_RE.exec(trimmed);
    if (headingMatch) {
      blocks.push({ type: "heading", text: headingMatch[1].trim() });
      i += 1;
      continue;
    }

    // Standalone section title ending in ":" (e.g. "Specifications:") followed by content
    if (
      /^[A-Za-z0-9][A-Za-z0-9 '&()/-]{2,44}:$/.test(trimmed) &&
      i + 1 < lines.length &&
      lines[i + 1].trim()
    ) {
      blocks.push({ type: "heading", text: trimmed.slice(0, -1).trim() });
      i += 1;
      continue;
    }

    if (CHECKLIST_RE.test(trimmed)) {
      const items = [];
      while (i < lines.length) {
        const m = CHECKLIST_RE.exec(lines[i].trim());
        if (!m) break;
        items.push(m[1].trim());
        i += 1;
      }
      blocks.push({ type: "checklist", items });
      continue;
    }

    if (BULLET_RE.test(trimmed)) {
      const items = [];
      while (i < lines.length) {
        const m = BULLET_RE.exec(lines[i].trim());
        if (!m) break;
        items.push(m[1].trim());
        i += 1;
      }
      blocks.push({ type: "bullets", items });
      continue;
    }

    if (ORDERED_RE.test(trimmed)) {
      const items = [];
      while (i < lines.length) {
        const m = ORDERED_RE.exec(lines[i].trim());
        if (!m) break;
        items.push(m[1].trim());
        i += 1;
      }
      blocks.push({ type: "ordered", items });
      continue;
    }

    if (CALLOUT_RE.test(trimmed)) {
      const noteLines = [];
      while (i < lines.length) {
        const m = CALLOUT_RE.exec(lines[i].trim());
        if (!m) break;
        noteLines.push(m[1].trim());
        i += 1;
      }
      blocks.push({ type: "callout", text: noteLines.join(" ") });
      continue;
    }

    // Consecutive "Label: Value" specification rows (or single spec row right after a heading)
    const firstSpec = isSpecLine(trimmed);
    const prevIsHeading = blocks.length > 0 && blocks[blocks.length - 1].type === "heading";
    const nextIsSpec = i + 1 < lines.length && Boolean(isSpecLine(lines[i + 1].trim()));
    if (firstSpec && (nextIsSpec || prevIsHeading)) {
      const rows = [];
      while (i < lines.length) {
        const row = isSpecLine(lines[i].trim());
        if (!row) break;
        rows.push(row);
        i += 1;
      }
      blocks.push({ type: "specs", rows });
      continue;
    }

    // Regular paragraph until blank line or next structured block
    const paraLines = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (!cur) break;
      if (
        DIVIDER_RE.test(cur) ||
        HEADING_RE.test(cur) ||
        CHECKLIST_RE.test(cur) ||
        BULLET_RE.test(cur) ||
        ORDERED_RE.test(cur) ||
        CALLOUT_RE.test(cur) ||
        /^[A-Za-z0-9][A-Za-z0-9 '&()/-]{2,44}:$/.test(cur)
      ) {
        break;
      }
      if (paraLines.length > 0 && isSpecLine(cur) && i + 1 < lines.length && isSpecLine(lines[i + 1].trim())) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: "paragraph", lines: paraLines });
    }
  }

  return blocks;
}

/**
 * Splits a single line of text into safe inline tokens supporting **bold** and *italic*.
 */
export function parseInlineTokens(text) {
  const str = String(text || "");
  if (!str) return [];
  const tokens = [];
  const pattern = /(\*\*([^*\n]+)\*\*|\*([^*\n]+)\*)/g;
  let lastIdx = 0;
  let match;

  while ((match = pattern.exec(str)) !== null) {
    if (match.index > lastIdx) {
      tokens.push({ type: "text", text: str.slice(lastIdx, match.index) });
    }
    if (match[2] !== undefined) {
      tokens.push({ type: "bold", text: match[2] });
    } else if (match[3] !== undefined) {
      tokens.push({ type: "italic", text: match[3] });
    }
    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < str.length) {
    tokens.push({ type: "text", text: str.slice(lastIdx) });
  }
  return tokens;
}

/**
 * Converts a structured/markdown product description into clean plain text for SEO metadata & JSON-LD.
 */
export function stripDescriptionMarkdown(raw) {
  return String(raw || "")
    .replace(/\r\n?/g, "\n")
    .replace(/^#{1,3}\s+/gm, "")
    .replace(/^(?:✓|✔|\[x\]|\+|-|•|>|\d+[.)])\s+/gim, "")
    .replace(/^(?:---|___|\*\*\*)$/gm, "")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

const KNOWN_SECTION_HEADINGS = [
  "Why You'll Love It",
  "Key Features",
  "Features",
  "Highlights",
  "Specifications",
  "Product Specifications",
  "Technical Specifications",
  "Dimensions & Specs",
  "Package Includes",
  "What's Included",
  "Care Instructions",
  "Shipping & Delivery",
];

const KNOWN_SPEC_LABELS = [
  "Frame Material",
  "Frame Finish",
  "Shelf Top",
  "Material",
  "Finish",
  "Color",
  "Colour",
  "Dimensions",
  "Size",
  "Weight Capacity",
  "Weight",
  "Mounting",
  "Availability",
  "Warranty",
];

/**
 * One-click smart formatter for Admin: converts a single wall-of-text product paragraph
 * (containing inline labels like "Why You'll Love It:", "Specifications:", "Package Includes:")
 * into clean headings, checkmark bullets, and spec rows.
 */
export function autoFormatDescription(raw) {
  const input = String(raw || "").replace(/\r\n?/g, "\n").trim();
  if (!input) return PRODUCT_DESCRIPTION_TEMPLATE;

  let text = input;

  // Promote well-known inline section headings onto their own ## Heading lines
  for (const heading of KNOWN_SECTION_HEADINGS) {
    const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?:^|\\s+)${escaped}:\\s*`, "gi");
    text = text.replace(re, `\n\n## ${heading}\n`);
  }

  // Split common inline specification labels onto individual lines
  for (const label of KNOWN_SPEC_LABELS) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?<!^|\\n)\\s+(${escaped}:\\s*)`, "g");
    text = text.replace(re, "\n$1");
  }

  // Convert inline "Feature Title: sentence." items under feature headings into ✓ **Feature Title:** bullets
  const lines = text.split("\n").map((l) => l.trim()).filter((l, idx, arr) => l || (idx > 0 && arr[idx - 1]));
  const out = [];
  let sectionMode = "intro";

  for (const line of lines) {
    if (!line) {
      if (out.length > 0 && out[out.length - 1] !== "") out.push("");
      continue;
    }

    if (HEADING_RE.test(line)) {
      const h = line.replace(/^#{1,3}\s+/, "").toLowerCase();
      if (/feature|love|highlight|benefit/.test(h)) sectionMode = "features";
      else if (/spec|dimension|detail/.test(h)) sectionMode = "specs";
      else if (/package|include/.test(h)) sectionMode = "package";
      else sectionMode = "other";
      if (out.length > 0 && out[out.length - 1] !== "") out.push("");
      out.push(line);
      continue;
    }

    if (sectionMode === "features" && !CHECKLIST_RE.test(line) && !BULLET_RE.test(line)) {
      // Split sentences that start with a Title Case "Feature Label: description"
      const splitFeatures = line
        .replace(/([.!?])\s+([A-Z][A-Za-z0-9 '&/-]{2,34}:\s+)/g, "$1\n$2")
        .split("\n");
      for (const f of splitFeatures) {
        const cleanF = f.trim();
        if (!cleanF) continue;
        const m = /^([A-Z][A-Za-z0-9 '&/-]{2,36}):\s+(.+)$/.exec(cleanF);
        out.push(m ? `✓ **${m[1]}:** ${m[2]}` : `✓ ${cleanF}`);
      }
      continue;
    }

    if (sectionMode === "package" && !BULLET_RE.test(line) && !CHECKLIST_RE.test(line)) {
      const items = line.split(/\s*[;,]\s+/).filter(Boolean);
      for (const item of items) {
        out.push(`- ${item.trim()}`);
      }
      continue;
    }

    out.push(line);
  }

  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

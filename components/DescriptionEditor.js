"use client";

import { useRef, useState } from "react";
import { PRODUCT_DESCRIPTION_TEMPLATE, autoFormatDescription } from "@/lib/description-format";
import ProductDescription from "./ProductDescription";

export default function DescriptionEditor({ value, onChange, id = "pf-desc" }) {
  const textareaRef = useRef(null);
  const [mode, setMode] = useState("write"); // "write" | "preview"
  const [notice, setNotice] = useState("");

  function updateAndFocus(nextValue, selStart, selEnd) {
    onChange(nextValue);
    setMode("write");
    setNotice("");
    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      if (typeof selStart === "number") {
        el.setSelectionRange(selStart, typeof selEnd === "number" ? selEnd : selStart);
      }
    });
  }

  function wrapSelection(before, after, placeholder) {
    const el = textareaRef.current;
    const text = String(value || "");
    const start = el ? el.selectionStart : text.length;
    const end = el ? el.selectionEnd : text.length;
    const selected = text.slice(start, end) || placeholder;
    const next = `${text.slice(0, start)}${before}${selected}${after}${text.slice(end)}`;
    updateAndFocus(next, start + before.length, start + before.length + selected.length);
  }

  function prefixSelectedLines(prefix, placeholder) {
    const el = textareaRef.current;
    const text = String(value || "");
    const start = el ? el.selectionStart : text.length;
    const end = el ? el.selectionEnd : text.length;

    if (start === end) {
      const needsLead = start > 0 && text[start - 1] !== "\n" ? "\n" : "";
      const snippet = `${needsLead}${prefix}${placeholder}`;
      const next = `${text.slice(0, start)}${snippet}${text.slice(end)}`;
      const phStart = start + needsLead.length + prefix.length;
      updateAndFocus(next, phStart, phStart + placeholder.length);
      return;
    }

    const lineStart = text.lastIndexOf("\n", start - 1) + 1;
    const rawEnd = text.indexOf("\n", end);
    const lineEnd = rawEnd === -1 ? text.length : rawEnd;
    const block = text.slice(lineStart, lineEnd);
    const formatted = block
      .split("\n")
      .map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return line;
        if (prefix === "1. ") return `${idx + 1}. ${trimmed.replace(/^\d+[.)]\s+/, "")}`;
        return `${prefix}${trimmed}`;
      })
      .join("\n");
    const next = `${text.slice(0, lineStart)}${formatted}${text.slice(lineEnd)}`;
    updateAndFocus(next, lineStart, lineStart + formatted.length);
  }

  function insertSnippet(snippet) {
    const el = textareaRef.current;
    const text = String(value || "");
    const pos = el ? el.selectionEnd : text.length;
    const lead = pos > 0 && text[pos - 1] !== "\n" ? "\n\n" : pos > 0 && text[pos - 2] !== "\n" ? "\n" : "";
    const next = `${text.slice(0, pos)}${lead}${snippet}${text.slice(pos)}`;
    const cursor = pos + lead.length + snippet.length;
    updateAndFocus(next, cursor, cursor);
  }

  function handleAutoFormat() {
    const current = String(value || "").trim();
    if (!current) {
      onChange(PRODUCT_DESCRIPTION_TEMPLATE);
      setNotice("Inserted structured template — customize the details below.");
      return;
    }
    const formatted = autoFormatDescription(current);
    onChange(formatted);
    setNotice("Auto-formatted into structured headings, bullet points & specs! Click Preview to inspect.");
  }

  function handleInsertTemplate() {
    const current = String(value || "").trim();
    if (current && !window.confirm("Replace current description with the structured Metal Canvas template?")) {
      return;
    }
    onChange(PRODUCT_DESCRIPTION_TEMPLATE);
    setMode("write");
    setNotice("Template loaded! Edit the headings, features, and specs for this product.");
  }

  function handleKeyDown(e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
      e.preventDefault();
      wrapSelection("**", "**", "bold text");
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "i") {
      e.preventDefault();
      wrapSelection("*", "*", "italic text");
    }
  }

  return (
    <div className="desc-editor">
      <div className="desc-editor-top">
        <label htmlFor={id} style={{ margin: 0 }}>
          Product description (Structured Editor) *
        </label>
        <div className="desc-mode-tabs" role="tablist" aria-label="Description editor mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "write"}
            className={`desc-mode-btn ${mode === "write" ? "active" : ""}`}
            onClick={() => setMode("write")}
          >
            Write
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "preview"}
            id="pf-desc-preview-tab"
            className={`desc-mode-btn ${mode === "preview" ? "active" : ""}`}
            onClick={() => setMode("preview")}
          >
            Live Preview
          </button>
        </div>
      </div>

      <div className="desc-toolbar" role="toolbar" aria-label="Description formatting controls">
        <button
          type="button"
          className="desc-tool-btn"
          title="Insert section heading (## Heading)"
          onClick={() => prefixSelectedLines("## ", "Key Features")}
        >
          <strong>H</strong> Heading
        </button>
        <button
          type="button"
          className="desc-tool-btn"
          title="Bold text (Ctrl+B)"
          onClick={() => wrapSelection("**", "**", "Strong highlight")}
        >
          <strong>B</strong>
        </button>
        <button
          type="button"
          className="desc-tool-btn"
          title="Italic text (Ctrl+I)"
          onClick={() => wrapSelection("*", "*", "emphasized text")}
        >
          <em>I</em>
        </button>
        <button
          type="button"
          className="desc-tool-btn"
          title="Feature checkmark list (✓ Feature)"
          onClick={() => prefixSelectedLines("✓ ", "**Feature:** Describe key benefit")}
        >
          ✓ Feature
        </button>
        <button
          type="button"
          className="desc-tool-btn"
          title="Bullet list (- Item)"
          onClick={() => prefixSelectedLines("- ", "List item")}
        >
          • Bullet
        </button>
        <button
          type="button"
          className="desc-tool-btn"
          title="Numbered list (1. Item)"
          onClick={() => prefixSelectedLines("1. ", "Step or highlight")}
        >
          1. List
        </button>
        <button
          type="button"
          className="desc-tool-btn"
          title="Insert specification table rows"
          onClick={() =>
            insertSnippet("## Specifications\nMaterial: Heavy-Duty Mild Steel\nFinish: Matte Black Powder Coat\nDimensions: 12 × 12 × 18 inches")
          }
        >
          Specs
        </button>
        <button
          type="button"
          className="desc-tool-btn"
          title="Highlight callout note (> Note)"
          onClick={() => prefixSelectedLines("> ", "Handcrafted in Lahore with 1-year finish warranty.")}
        >
          Note
        </button>
        <button
          type="button"
          className="desc-tool-btn"
          title="Insert horizontal divider"
          onClick={() => insertSnippet("---")}
        >
          —
        </button>

        <div className="desc-toolbar-right">
          <button
            type="button"
            className="desc-tool-btn desc-tool-accent"
            id="pf-desc-autoformat"
            title="Automatically turn a plain paragraph into structured headings, features & specs"
            onClick={handleAutoFormat}
          >
            ✨ Auto-Format
          </button>
          <button
            type="button"
            className="desc-tool-btn"
            id="pf-desc-template"
            title="Load ready-made Metal Canvas description template"
            onClick={handleInsertTemplate}
          >
            Use Template
          </button>
        </div>
      </div>

      {mode === "write" ? (
        <textarea
          ref={textareaRef}
          id={id}
          className="textarea desc-textarea"
          rows={11}
          required
          placeholder={`Write an intro paragraph, then use the toolbar above for:\n## Key Features\n✓ **Built to Last:** Heavy-duty steel frame\n\n## Specifications\nMaterial: Mild Steel + Wood`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
        />
      ) : (
        <div className="desc-preview-pane" id="pf-desc-preview">
          {String(value || "").trim() ? (
            <ProductDescription text={value} />
          ) : (
            <p className="muted" style={{ margin: 0 }}>
              Nothing to preview yet — write a description or click <strong>Use Template</strong>.
            </p>
          )}
        </div>
      )}

      {notice && (
        <div className="desc-editor-notice" role="status">
          {notice}
        </div>
      )}

      <div className="desc-editor-hint muted">
        Tip: Use <code>## Heading</code>, <code>✓ Feature</code>, <code>- Bullet</code>, <code>Label: Value</code> (for Spec tables), <code>**Bold**</code>, or click <strong>✨ Auto-Format</strong> on pasted text.
      </div>
    </div>
  );
}

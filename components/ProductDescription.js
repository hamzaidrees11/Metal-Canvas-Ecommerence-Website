import { Fragment } from "react";
import { parseInlineTokens, parseProductDescription } from "@/lib/description-format";

function InlineFormatted({ text }) {
  const tokens = parseInlineTokens(text);
  return tokens.map((tok, idx) => {
    if (tok.type === "bold") return <strong key={idx}>{tok.text}</strong>;
    if (tok.type === "italic") return <em key={idx}>{tok.text}</em>;
    return <Fragment key={idx}>{tok.text}</Fragment>;
  });
}

export default function ProductDescription({ text, className = "" }) {
  const blocks = parseProductDescription(text);
  if (blocks.length === 0) return null;

  return (
    <div className={`pdp-desc-rich ${className}`.trim()}>
      {blocks.map((block, idx) => {
        if (block.type === "heading") {
          return (
            <h3 key={idx} className="pdp-desc-heading">
              <InlineFormatted text={block.text} />
            </h3>
          );
        }

        if (block.type === "checklist") {
          return (
            <ul key={idx} className="pdp-desc-checklist">
              {block.items.map((item, ii) => (
                <li key={ii}>
                  <span className="pdp-desc-check" aria-hidden="true">✓</span>
                  <span>
                    <InlineFormatted text={item} />
                  </span>
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === "bullets") {
          return (
            <ul key={idx} className="pdp-desc-bullets">
              {block.items.map((item, ii) => (
                <li key={ii}>
                  <InlineFormatted text={item} />
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === "ordered") {
          return (
            <ol key={idx} className="pdp-desc-ordered">
              {block.items.map((item, ii) => (
                <li key={ii}>
                  <InlineFormatted text={item} />
                </li>
              ))}
            </ol>
          );
        }

        if (block.type === "specs") {
          return (
            <dl key={idx} className="pdp-desc-specs">
              {block.rows.map((row, ri) => (
                <div key={ri} className="pdp-desc-spec-row">
                  <dt>{row.label}</dt>
                  <dd>
                    <InlineFormatted text={row.value} />
                  </dd>
                </div>
              ))}
            </dl>
          );
        }

        if (block.type === "callout") {
          return (
            <div key={idx} className="pdp-desc-callout">
              <InlineFormatted text={block.text} />
            </div>
          );
        }

        if (block.type === "divider") {
          return <hr key={idx} className="pdp-desc-divider" />;
        }

        return (
          <p key={idx} className="pdp-desc-para">
            {block.lines.map((ln, li) => (
              <Fragment key={li}>
                {li > 0 && <br />}
                <InlineFormatted text={ln} />
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

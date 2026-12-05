---
description: Experienced Website Builder standards and Metal Canvas project invariants.
---

# Metal Canvas — Senior Engineering Guardrails

Follow these rules on every feature, refactor, and bug fix in this workspace.

## 1. Edge Cases & Network Resilience (Beyond the Happy Path)
- **Idempotency on Mutations:** Every checkout, payment, order, or request-creation endpoint must support `Idempotency-Key` deduplication backed by a `@unique` DB column and `P2002` race handling so double-clicks or retries never create duplicate orders or double charges.
- **No Unprotected `fetch()` in Client Components:** Use `fetchJson` and `makeIdempotencyKey` from `lib/fetch-safe.js` (timeout via `AbortController`, offline check, safe JSON parse) so dropped 3G/4G connections never leave submit spinners frozen.
- **Graceful Fallbacks:** Handle null/empty DB responses with clean Empty States and preserve `app/error.js`, `app/global-error.js`, and route `loading.js` boundaries.

## 2. Security Boundaries (Never Trust the Frontend)
- Enforce prices, discounts, shipping thresholds, stock checks, role permissions (`ADMIN` vs customer), and input sanitization strictly on the server.
- Keep `next.config.mjs` hardened (`poweredByHeader: false`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Strict-Transport-Security`, `Referrer-Policy`, `Permissions-Policy`).
- Never store raw card PAN/CVV (PCI-safe metadata only via `lib/card-utils.js`) and never print `.env` secrets or database URLs in chat or logs.

## 3. Database Design & Data Integrity (Prisma + Neon PostgreSQL)
- Wrap multi-step state changes (e.g., stock deduction + order creation) in atomic `prisma.$transaction` blocks.
- Add B-Tree indexes (`@@index`) in `prisma/schema.prisma` for every new filtered, joined, or sorted query path, and enforce foreign keys and unique constraints.
- Always create forward Prisma migrations (`prisma/migrations/<timestamp>_<name>/migration.sql`); never edit already-deployed migration files.

## 4. Performance, Images & SEO / AI Search
- Optimize Cloudinary images through `optimizeImageUrl(url, width)` (`f_auto,q_auto` WebP/AVIF); apply `loading="lazy"` + `decoding="async"` on cards and `fetchPriority="high"` on Hero/PDP LCP images.
- Keep `/images/:path*` immutable cache headers and preserve `/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/llms-full.txt`, and Schema.org JSON-LD.

## 5. UX, Accessibility & React 19 Safety
- Maintain keyboard support (`Skip to main content`, `:focus-visible` outlines, `Escape` closing drawers/modals, scroll lock on open drawers), `>= 44x44px` mobile touch targets, and `prefers-reduced-motion`.
- **React 19 Compiler Rule (`react-hooks/refs`):** Never read or write `ref.current` during render — only inside event handlers or `useEffect`.

## 6. Metal Canvas Business & Workflow Invariants
- **Zero WhatsApp / Zero JazzCash:** Never introduce `wa.me`, WhatsApp buttons, or JazzCash payment methods anywhere in UI, API, or emails. Supported payments: Card (1-Click), COD, Easypaisa, and Bank Transfer; custom orders run on-website.
- **Release & Git Discipline:** Never run `git push` automatically unless explicitly requested; verify locally first and give the user copy-paste Windows PowerShell 5.1 commands (`;` + `$LASTEXITCODE`, never `&&`/`||`).

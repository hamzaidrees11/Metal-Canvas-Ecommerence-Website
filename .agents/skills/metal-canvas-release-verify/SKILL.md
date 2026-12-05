---
name: metal-canvas-release-verify
description: >-
  Run the full Metal Canvas pre-deploy verification suite, handle Neon PostgreSQL
  migrations on Heroku without P1002 advisory-lock timeouts, execute single-command
  Windows PowerShell production smoke tests, and verify live production health,
  SMTP, Cloudinary, and Search Console status. Use before recommending a deploy,
  after schema/API changes, or when debugging Heroku release or live integration errors.
---

# Metal Canvas Release, Migration & Diagnostics Runbook

Follow these exact steps whenever modifying database schemas, security/API routes, or preparing a production release.

## 1. Neon PostgreSQL & Heroku Migration Safety
- Heroku `DATABASE_URL` uses Neon's `-pooler` endpoint. `lib/db-url.js` automatically strips `-pooler` for Prisma migrations unless `DATABASE_URL_UNPOOLED` is explicitly set — do not bypass `lib/db-url.js` in `prisma.config.ts` or release scripts.
- `scripts/heroku-release.mjs` wakes Neon, clears orphaned Prisma lock `72707369`, and runs `prisma migrate deploy` with `PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK=1` to prevent `P1002` timeouts. Keep this flow intact.
- After editing `prisma/schema.prisma`, always add a timestamped SQL migration under `prisma/migrations/<YYYYMMDDHHMMSS>_<name>/migration.sql` and validate it before building.

## 2. Mandatory Local Pre-Deploy Verification Chain (Windows PowerShell 5.1)
Run in order; stop and fix on any non-zero exit code:

1. **Schema, Unit Tests & Lint (Sandboxed):**
   ```powershell
   npx prisma validate; if ($LASTEXITCODE -eq 0) { npm run test:unit }; if ($LASTEXITCODE -eq 0) { npm run lint }
   ```
   Confirm: schema valid, 0 unit failures, and **0 ESLint errors**.

2. **Production Build:**
   ```powershell
   npm run build
   ```
   Note: On Windows, Turbopack (`next build`) requires running outside the sandbox if NTFS junction creation (`os error 5`) or Google Fonts download is blocked.

3. **Local Production Server Smoke Test (Single Command):**
   Start `next start`, wait for `/robots.txt`, run `tests/automation.test.mjs` against localhost, and stop the process in `finally` (all within one PowerShell invocation):
   ```powershell
   $p = Start-Process -FilePath "node" -ArgumentList "node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","3109" -PassThru -WindowStyle Hidden; try { $ready = $false; for ($i = 0; $i -lt 40; $i++) { try { $r = Invoke-WebRequest -Uri "http://127.0.0.1:3109/robots.txt" -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { $ready = $true; break } } catch { Start-Sleep -Milliseconds 500 } }; if (-not $ready) { throw "Server not ready" }; $env:TEST_BASE_URL = "http://127.0.0.1:3109"; node --test tests/automation.test.mjs; $code = $LASTEXITCODE } finally { if ($p -and -not $p.HasExited) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue } }; exit $code
   ```
   Confirm: 100% pass across auth guards, RBAC, zero WhatsApp/JazzCash, SEO/`llms.txt`, HTTP security headers, `/images/*` immutable cache, `/api/health`, and `.skip-link` accessibility.

## 3. Post-Deploy & Live Diagnostics Checklist
- **App & DB Health:** Check `GET https://www.metalcanvas.me/api/health` (`status: "ok"`, `dbLatencyMs` present, `Cache-Control: no-store`).
- **Live SMTP (Admin Session Required):** Probe `/api/admin/test-email?verify=1` (uses `lib/email-config.js`, strips Gmail App Password spaces, uses personal Gmail App Password rather than institutional accounts that block SMTP auth).
- **Live Cloudinary (Admin Session Required):** Probe `/api/admin/test-cloudinary?verify=1` (uses `lib/cloudinary-config.js` to catch placeholder secrets).
- **Google Search Console Sitemaps:** Submit `sitemap.xml` (no leading `/`) to avoid `Couldn't fetch` double-slash issues.
- **Rollback:** Follow [PRODUCTION_OPS.md](../../../PRODUCTION_OPS.md) (`heroku releases:rollback` + Neon point-in-time restore).

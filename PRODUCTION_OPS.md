# Metal Canvas — Production Operations, Branching & Rollback Runbook

## 1. Safe Feature Branch Workflow (Never Test Blindly on Live)
1. Create a feature branch before making changes:
   ```powershell
   git checkout -b feat/my-change
   ```
2. Run all local quality gates before merging to `main`:
   ```powershell
   npm run test:unit
   npm run lint
   npm run build
   ```
3. Merge into `main`, tag the release, and deploy:
   ```powershell
   git checkout main
   git merge --no-ff feat/my-change
   git tag -a v1.0.0 -m "Stable production release"
   git push origin main --tags
   ```

## 2. Instant Post-Deploy Verification
- Health & DB latency check: `https://www.metalcanvas.me/api/health`
- Full live non-polluting test suite:
  ```powershell
  npm run test:all
  npm run test:automation
  ```
- Live service checks in Admin:
  - `https://www.metalcanvas.me/admin/settings#email-diagnostics`
  - `https://www.metalcanvas.me/admin/settings#cloudinary-diagnostics`
  - `https://www.metalcanvas.me/admin/settings#seo-diagnostics`

## 3. Instant 5-Second Rollback (If a Deploy Ever Breaks)
- **Heroku Dashboard:** Open your app -> **Activity** tab -> click **Roll back to here** on the last green release.
- **Git revert:**
  ```powershell
  git revert HEAD
  git push origin main
  ```
- **Neon Database Instant Restore (Point-in-Time Recovery):** Neon Console -> **Branches** -> **Restore** to any timestamp before an accidental deletion.

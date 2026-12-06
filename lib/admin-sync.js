import "server-only";
import crypto from "node:crypto";
import { prisma } from "./prisma";
import { resolveConfiguredAdmin, syncAdminAccount } from "./admin-sync-core";

let syncedSig = null;
let inFlight = null;

/**
 * Automatically syncs ADMIN_EMAIL & ADMIN_PASSWORD from Heroku Config Vars into PostgreSQL
 * once per server boot (or whenever env values change), so editing Config Vars in Heroku
 * takes effect immediately without needing a new Git deploy.
 */
export async function ensureAdminSynced() {
  const cfg = resolveConfiguredAdmin(process.env, { allowDefault: false });
  if (!cfg.configured) return null;

  const sig = crypto.createHash("sha256").update(`${cfg.email}\0${cfg.password}`).digest("hex");
  if (syncedSig === sig) return { synced: true, cached: true };
  if (inFlight) return inFlight;

  inFlight = syncAdminAccount(prisma, process.env, { allowDefault: false })
    .then((res) => {
      if (res?.synced) syncedSig = sig;
      return res;
    })
    .catch((err) => {
      console.error("[admin-sync error]", err?.message || err);
      return null;
    })
    .finally(() => {
      inFlight = null;
    });

  return inFlight;
}

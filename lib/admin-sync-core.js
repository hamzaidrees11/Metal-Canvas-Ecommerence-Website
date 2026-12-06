// Pure, test-safe admin account synchronization driven by ADMIN_EMAIL & ADMIN_PASSWORD Config Vars.
// Ensures changing ADMIN_EMAIL in Heroku Config Vars:
//   1. Activates the new admin email & password automatically (even without a git push).
//   2. Renames the existing admin account OR deletes empty displaced/demoted admin accounts
//      (and revokes passwords on any displaced account that has order history) so the old
//      admin email can NEVER still log in with the old admin credentials.
import crypto from "node:crypto";
import bcrypt from "bcryptjs";

/** Extracts and normalizes configured admin credentials from process.env. */
export function resolveConfiguredAdmin(env = process.env, { allowDefault = false } = {}) {
  const rawEmail = String(env.ADMIN_EMAIL || "").trim().toLowerCase();
  const rawPass = String(env.ADMIN_PASSWORD || "").trim();
  const email = rawEmail || (allowDefault ? "admin@metalcanvas.pk" : "");
  const password = rawPass || (allowDefault ? "admin123" : "");
  const validEmail = Boolean(email && /^\S+@\S+\.\S+$/.test(email));
  return {
    configured: validEmail,
    hasPassword: Boolean(password),
    email: validEmail ? email : "",
    password,
  };
}

function getHistoryCount(user) {
  const c = user?._count;
  if (!c) return 0;
  return (
    Number(c.orders || 0) +
    Number(c.reviews || 0) +
    Number(c.customRequests || 0) +
    Number(c.savedCards || 0)
  );
}

async function revokeDisplacedAdmins(db, candidates) {
  let deletedCount = 0;
  let demotedCount = 0;

  for (const oldUser of candidates) {
    const historyCount = getHistoryCount(oldUser);
    if (historyCount === 0 && typeof db.user.delete === "function") {
      try {
        await db.user.delete({ where: { id: oldUser.id } });
        deletedCount += 1;
        continue;
      } catch {
        // Fall through to demote + lock password if any FK prevents deletion
      }
    }

    const lockedPassword = await bcrypt.hash(crypto.randomBytes(24).toString("hex"), 10);
    const updateData = {
      role: "USER",
      password: lockedPassword,
    };
    if (oldUser.name === "Metal Canvas Admin") {
      updateData.name = "Former Admin";
    }
    await db.user.update({ where: { id: oldUser.id }, data: updateData });
    demotedCount += 1;
  }

  return { deletedCount, demotedCount };
}

/**
 * Syncs the Prisma User table with ADMIN_EMAIL & ADMIN_PASSWORD.
 * - If the new ADMIN_EMAIL already exists, promotes it to ADMIN, syncs its password,
 *   and removes/locks ALL previous admin accounts (including any previously-demoted
 *   orphan "Metal Canvas Admin" / legacy "CUSTOMER" rows).
 * - If the new ADMIN_EMAIL does not exist yet and an existing ADMIN exists, renames that
 *   admin account to the new email and cleans up any extra/orphan admin accounts.
 * - If no ADMIN exists yet (and password is set), creates the configured admin account
 *   and cleans up any orphan demoted admin rows.
 */
export async function syncAdminAccount(db, env = process.env, { allowDefault = false } = {}) {
  const cfg = resolveConfiguredAdmin(env, { allowDefault });
  if (!cfg.configured) return { synced: false, reason: "not_configured" };

  const [targetUser, candidateAdmins] = await Promise.all([
    db.user.findUnique({ where: { email: cfg.email } }),
    db.user.findMany({
      where: {
        OR: [{ role: "ADMIN" }, { role: "CUSTOMER" }, { name: "Metal Canvas Admin" }],
      },
      include: {
        _count: {
          select: { orders: true, reviews: true, customRequests: true, savedCards: true },
        },
      },
      orderBy: { id: "asc" },
    }),
  ]);

  const existingAdmins = candidateAdmins.filter((u) => u.role === "ADMIN");

  const needsHashFor = async (user) => {
    if (!cfg.hasPassword) return false;
    if (!user?.password) return true;
    try {
      return !(await bcrypt.compare(cfg.password, user.password));
    } catch {
      return true;
    }
  };

  if (targetUser) {
    const updateData = {};
    if (targetUser.role !== "ADMIN") updateData.role = "ADMIN";
    if (await needsHashFor(targetUser)) {
      updateData.password = await bcrypt.hash(cfg.password, 10);
    }
    if (Object.keys(updateData).length > 0) {
      await db.user.update({ where: { id: targetUser.id }, data: updateData });
    }

    const displaced = candidateAdmins.filter((u) => u.id !== targetUser.id);
    const { deletedCount, demotedCount } = await revokeDisplacedAdmins(db, displaced);

    return {
      synced: true,
      action: deletedCount + demotedCount > 0 ? "promoted_and_revoked_old" : "verified",
      email: cfg.email,
      deletedCount,
      demotedCount,
    };
  }

  if (existingAdmins.length > 0) {
    const primary = existingAdmins[0];
    const previousEmail = primary.email;
    const updateData = { email: cfg.email, role: "ADMIN" };
    if (await needsHashFor(primary)) {
      updateData.password = await bcrypt.hash(cfg.password, 10);
    }
    await db.user.update({ where: { id: primary.id }, data: updateData });

    const displaced = candidateAdmins.filter((u) => u.id !== primary.id);
    const { deletedCount, demotedCount } = await revokeDisplacedAdmins(db, displaced);

    return {
      synced: true,
      action: "renamed",
      previousEmail,
      email: cfg.email,
      deletedCount,
      demotedCount,
    };
  }

  if (!cfg.hasPassword) {
    return { synced: false, reason: "password_required_to_create" };
  }

  const passwordHash = await bcrypt.hash(cfg.password, 10);
  await db.user.create({
    data: {
      name: "Metal Canvas Admin",
      email: cfg.email,
      password: passwordHash,
      role: "ADMIN",
    },
  });

  const { deletedCount, demotedCount } = await revokeDisplacedAdmins(db, candidateAdmins);

  return {
    synced: true,
    action: "created",
    email: cfg.email,
    deletedCount,
    demotedCount,
  };
}

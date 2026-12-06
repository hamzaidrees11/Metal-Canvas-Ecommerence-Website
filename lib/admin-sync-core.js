// Pure, test-safe admin account synchronization driven by ADMIN_EMAIL & ADMIN_PASSWORD Config Vars.
// Ensures changing ADMIN_EMAIL in Heroku Config Vars:
//   1. Activates the new admin email & password automatically (even without a git push).
//   2. Renames the existing admin account (or demotes any previous admin emails to CUSTOMER)
//      so the old admin email NEVER keeps admin access.
import bcrypt from "bcryptjs";

/** Extracts and normalizes configured admin credentials from process.env. */
export function resolveConfiguredAdmin(env = process.env, { allowDefault = false } = {}) {
  const rawEmail = String(env.ADMIN_EMAIL || "").trim().toLowerCase();
  const rawPass = String(env.ADMIN_PASSWORD || "").trim();
  const email = rawEmail || (allowDefault ? "admin@metalcanvas.pk" : "");
  const password = rawPass || (allowDefault ? "admin123" : "");
  return {
    configured: Boolean(email && password && /^\S+@\S+\.\S+$/.test(email)),
    email,
    password,
  };
}

/**
 * Syncs the Prisma User table with ADMIN_EMAIL & ADMIN_PASSWORD.
 * - If the new ADMIN_EMAIL does not exist yet and an existing ADMIN exists, renames that
 *   admin account to the new email (so the old email immediately stops logging in as admin).
 * - If the new ADMIN_EMAIL already exists (e.g. an existing customer account), promotes it
 *   to ADMIN, syncs its password, and demotes all other ADMIN accounts to CUSTOMER.
 * - If no ADMIN exists yet, creates the configured admin account.
 */
export async function syncAdminAccount(db, env = process.env, { allowDefault = false } = {}) {
  const cfg = resolveConfiguredAdmin(env, { allowDefault });
  if (!cfg.configured) return { synced: false, reason: "not_configured" };

  const [targetUser, existingAdmins] = await Promise.all([
    db.user.findUnique({ where: { email: cfg.email } }),
    db.user.findMany({ where: { role: "ADMIN" }, orderBy: { id: "asc" } }),
  ]);

  const needsHashFor = async (user) => {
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

    const otherAdminIds = existingAdmins.filter((a) => a.id !== targetUser.id).map((a) => a.id);
    if (otherAdminIds.length > 0) {
      await db.user.updateMany({
        where: { id: { in: otherAdminIds } },
        data: { role: "CUSTOMER" },
      });
    }
    return {
      synced: true,
      action: otherAdminIds.length > 0 ? "promoted_and_demoted_old" : "verified",
      email: cfg.email,
      demotedCount: otherAdminIds.length,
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

    const extraAdminIds = existingAdmins.slice(1).map((a) => a.id);
    if (extraAdminIds.length > 0) {
      await db.user.updateMany({
        where: { id: { in: extraAdminIds } },
        data: { role: "CUSTOMER" },
      });
    }
    return {
      synced: true,
      action: "renamed",
      previousEmail,
      email: cfg.email,
      demotedCount: extraAdminIds.length,
    };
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
  return { synced: true, action: "created", email: cfg.email, demotedCount: 0 };
}

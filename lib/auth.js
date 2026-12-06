import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "./prisma";
import { ensureAdminSynced } from "./admin-sync";

const COOKIE = "mc_session";
const MAX_AGE = 60 * 60 * 24 * 7; // 7 days

function key() {
  const secret = process.env.AUTH_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET environment variable must be set in production.");
  }
  return new TextEncoder().encode(secret || "dev-only-secret-change-me");
}

/** Signs a session token and stores it in an httpOnly cookie. */
export async function createSession(user) {
  const token = await new SignJWT({ sub: String(user.id), role: user.role, email: user.email })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(key());

  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroySession() {
  const store = await cookies();
  store.set(COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

/** Returns the logged-in user (without password) or null. Deduplicated per request via React.cache. */
export const getCurrentUser = cache(async () => {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    if (payload?.role === "ADMIN" || payload?.role === "CUSTOMER") {
      await ensureAdminSynced();
    }
    const user = await prisma.user.findUnique({
      where: { id: Number(payload.sub) },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        address: true,
        city: true,
        province: true,
        postalCode: true,
        createdAt: true,
      },
    });
    if (!user) return null;
    // If an admin's email was changed or admin role was revoked via Config Vars, invalidate old sessions immediately
    if (payload?.email && user.email.toLowerCase() !== String(payload.email).toLowerCase()) {
      return null;
    }
    if (payload?.role === "ADMIN" && user.role !== "ADMIN") {
      return null;
    }
    if (user.role === "CUSTOMER") {
      return null;
    }
    return user;
  } catch {
    return null;
  }
});

export async function requireAdmin() {
  const user = await getCurrentUser();
  return user?.role === "ADMIN" ? user : null;
}

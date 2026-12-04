import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import { makeCardFingerprint, validateCardInput } from "@/lib/card-utils";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const CARD_SELECT = {
  id: true,
  holderName: true,
  brand: true,
  last4: true,
  expMonth: true,
  expYear: true,
  isDefault: true,
  createdAt: true,
};

// GET /api/account/cards -> list current user's saved 1-click cards (masked)
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return fail("Please log in.", 401);

  const cards = await prisma.savedCard.findMany({
    where: { userId: user.id },
    select: CARD_SELECT,
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });
  return ok({ cards });
}

// POST /api/account/cards -> validate & save a new card (masked only — never stores full PAN/CVV)
export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return fail("Please log in to save a payment card.", 401);

  const ip = getClientIp(request);
  const rl = checkRateLimit(`cards:${user.id}:${ip}`, { limit: 15, windowMs: 15 * 60_000 });
  if (!rl.allowed) return fail(`Too many card attempts. Try again in ${rl.retryAfterSeconds}s.`, 429);

  const body = await readJson(request);
  const check = validateCardInput(body);
  if (check.error) return fail(check.error);

  const existingCount = await prisma.savedCard.count({ where: { userId: user.id } });
  if (existingCount >= 6) return fail("You can save up to 6 cards. Remove an old card first.");

  const { holderName, brand, last4, expMonth, expYear } = check.card;
  const fingerprint = makeCardFingerprint(user.id, brand, last4, expMonth, expYear);
  const makeDefault = body.isDefault === true || existingCount === 0;

  try {
    const card = await prisma.$transaction(async (tx) => {
      if (makeDefault) {
        await tx.savedCard.updateMany({ where: { userId: user.id }, data: { isDefault: false } });
      }
      return tx.savedCard.upsert({
        where: { userId_fingerprint: { userId: user.id, fingerprint } },
        update: { holderName, isDefault: makeDefault },
        create: {
          userId: user.id,
          holderName,
          brand,
          last4,
          expMonth,
          expYear,
          fingerprint,
          isDefault: makeDefault,
        },
        select: CARD_SELECT,
      });
    });
    return ok({ card }, 201);
  } catch (err) {
    return fail(err?.message || "Could not save card.", 500);
  }
}

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, fail } from "@/lib/api";

async function getId(ctx) {
  const n = parseInt((await ctx.params).id, 10);
  return Number.isFinite(n) ? n : null;
}

// PATCH /api/account/cards/:id -> set this card as the default 1-click payment card
export async function PATCH(_request, ctx) {
  const user = await getCurrentUser();
  if (!user) return fail("Please log in.", 401);
  const id = await getId(ctx);
  if (!id) return fail("Card not found.", 404);

  const existing = await prisma.savedCard.findFirst({ where: { id, userId: user.id } });
  if (!existing) return fail("Card not found.", 404);

  const card = await prisma.$transaction(async (tx) => {
    await tx.savedCard.updateMany({ where: { userId: user.id }, data: { isDefault: false } });
    return tx.savedCard.update({
      where: { id },
      data: { isDefault: true },
      select: { id: true, holderName: true, brand: true, last4: true, expMonth: true, expYear: true, isDefault: true },
    });
  });

  return ok({ card });
}

// DELETE /api/account/cards/:id -> remove saved card
export async function DELETE(_request, ctx) {
  const user = await getCurrentUser();
  if (!user) return fail("Please log in.", 401);
  const id = await getId(ctx);
  if (!id) return fail("Card not found.", 404);

  const existing = await prisma.savedCard.findFirst({ where: { id, userId: user.id } });
  if (!existing) return fail("Card not found.", 404);

  await prisma.$transaction(async (tx) => {
    await tx.savedCard.delete({ where: { id } });
    if (existing.isDefault) {
      const next = await tx.savedCard.findFirst({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
      });
      if (next) {
        await tx.savedCard.update({ where: { id: next.id }, data: { isDefault: true } });
      }
    }
  });

  return ok({ deleted: true });
}

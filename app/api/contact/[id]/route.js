import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import { getStoreSettings } from "@/lib/settings";
import { sendContactReplyEmail } from "@/lib/email";

async function getId(ctx) {
  const n = parseInt((await ctx.params).id, 10);
  return Number.isFinite(n) ? n : null;
}

export async function PATCH(request, ctx) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const id = await getId(ctx);
  if (!id) return fail("Message not found.", 404);

  const existing = await prisma.contactMessage.findUnique({ where: { id } });
  if (!existing) return fail("Message not found.", 404);

  const body = await readJson(request);

  // Admin sending a live email reply directly from the website
  if (body.reply !== undefined) {
    const replyText = String(body.reply || "").trim();
    if (replyText.length < 2) return fail("Please enter a reply message.");
    const settings = await getStoreSettings();
    const mailResult = await sendContactReplyEmail(existing, replyText, settings);
    const msg = await prisma.contactMessage.update({
      where: { id },
      data: {
        adminReply: replyText.slice(0, 3000),
        repliedAt: new Date(),
        read: true,
      },
    });
    return ok({ message: msg, mailResult });
  }

  const msg = await prisma.contactMessage.update({
    where: { id },
    data: { read: Boolean(body.read) },
  });
  return ok({ message: msg });
}

export async function DELETE(_request, ctx) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const id = await getId(ctx);
  if (!id) return fail("Message not found.", 404);
  await prisma.contactMessage.delete({ where: { id } }).catch(() => null);
  return ok({ deleted: true });
}

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { fail } from "@/lib/api";
import { getStoreSettings } from "@/lib/settings";
import { normalizePakPhone } from "@/lib/store";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { customReceiptPdfFilename, generateCustomReceiptPdf } from "@/lib/receipt-pdf";

export const dynamic = "force-dynamic";

// GET /api/custom-requests/[id]/pdf
// Downloads the exact Metal Canvas Official Original Receipt / Custom Order PDF file
// (accessible to Admin, the logged-in owner customer, or verified ?contact= on /track).
export async function GET(request, ctx) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`cr-pdf:${ip}`, { limit: 30, windowMs: 15 * 60_000 });
  if (!rl.allowed) return fail(`Too many download attempts. Try again in ${rl.retryAfterSeconds}s.`, 429);

  const rawParam = String((await ctx.params).id || "").trim();
  if (!rawParam) return fail("Custom request not found.", 404);

  const isNumeric = /^\d+$/.test(rawParam);
  let cr = isNumeric
    ? await prisma.customRequest.findUnique({ where: { id: parseInt(rawParam, 10) } })
    : await prisma.customRequest.findUnique({ where: { requestNo: rawParam.toUpperCase() } });
  if (!cr && isNumeric) {
    cr = await prisma.customRequest.findUnique({ where: { requestNo: rawParam } });
  }

  if (!cr) return fail("Custom request not found.", 404);

  const user = await getCurrentUser();
  const url = new URL(request.url);
  const contact = String(url.searchParams.get("contact") || "").trim();

  const isAdmin = user?.role === "ADMIN";
  const isOwner = Boolean(
    user &&
      (cr.userId === user.id ||
        (cr.email && cr.email.toLowerCase() === user.email.toLowerCase()) ||
        (user.phone && normalizePakPhone(user.phone) === normalizePakPhone(cr.phone)))
  );
  const contactMatch =
    Boolean(contact) &&
    ((Boolean(cr.email) && contact.toLowerCase() === cr.email.toLowerCase()) ||
      normalizePakPhone(contact) === normalizePakPhone(cr.phone));

  if (!isAdmin && !isOwner && !contactMatch) {
    return fail("Authorization required to download this receipt PDF.", 403);
  }

  const settings = await getStoreSettings();
  const pdfBuffer = generateCustomReceiptPdf({
    request: cr,
    settings,
    generatedAt: new Date(),
  });
  const filename = customReceiptPdfFilename(cr);

  return new Response(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Length": String(pdfBuffer.length),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

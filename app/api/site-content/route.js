import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import { getSiteContent, resetSiteContent, saveSiteContent } from "@/lib/site-content";

export async function GET() {
  const content = await getSiteContent();
  return ok({ content });
}

export async function PUT(request) {
  if (!(await requireAdmin())) return fail("Admin access required.", 403);
  const body = await readJson(request);
  if (body.reset === true) {
    const content = await resetSiteContent();
    revalidatePath("/", "layout");
    return ok({ content, reset: true });
  }
  const content = await saveSiteContent(body.content || body);
  revalidatePath("/", "layout");
  return ok({ content });
}

import { getStoreSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

// Official Bing Webmaster Tools XML verification endpoint (/BingSiteAuth.xml)
export async function GET() {
  const settings = await getStoreSettings();
  const code = String(settings.bingVerification || process.env.BING_SITE_VERIFICATION || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "");

  if (!code) {
    return new Response("Bing site verification code is not configured yet.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const xml = `<?xml version="1.0"?>\n<users>\n  <user>${code}</user>\n</users>\n`;
  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}

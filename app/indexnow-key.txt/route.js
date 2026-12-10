import { getIndexNowConfig } from "@/lib/indexnow";

export const dynamic = "force-dynamic";

export function GET() {
  const { key } = getIndexNowConfig(process.env);
  return new Response(key, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}

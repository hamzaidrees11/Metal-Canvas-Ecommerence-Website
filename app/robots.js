import { getCanonicalBase } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default function robots() {
  const base = getCanonicalBase(process.env);
  const privatePaths = [
    "/admin/",
    "/api/",
    "/account/",
    "/cart",
    "/checkout",
    "/order/",
    "/login",
    "/register",
    "/forgot-password",
    "/reset-password",
  ];

  // Explicitly welcome search engines AND AI discovery / citation crawlers (ChatGPT, Gemini, Perplexity, Claude, Apple)
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/llms.txt", "/llms-full.txt", "/sitemap.xml"],
        disallow: privatePaths,
      },
      {
        userAgent: [
          "Googlebot",
          "Google-Extended",
          "Bingbot",
          "msnbot",
          "DuckDuckBot",
          "Slurp",
          "Yandex",
          "OAI-SearchBot",
          "ChatGPT-User",
          "GPTBot",
          "PerplexityBot",
          "ClaudeBot",
          "Claude-SearchBot",
          "Applebot",
          "Applebot-Extended",
          "Meta-ExternalAgent",
        ],
        allow: ["/", "/llms.txt", "/llms-full.txt", "/sitemap.xml"],
        disallow: privatePaths,
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}

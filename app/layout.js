import { Fraunces, Manrope } from "next/font/google";
import "./globals.css";
import { getStoreSettings } from "@/lib/settings";
import { getSiteContent, themeStyleFor } from "@/lib/site-content";
import { buildOrganizationAndWebsiteLd, getCanonicalBase } from "@/lib/seo";
import { CartProvider } from "@/components/CartProvider";
import { WishlistProvider } from "@/components/WishlistProvider";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import JsonLd from "@/components/JsonLd";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  axes: ["opsz"],
  display: "swap",
});
const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  display: "swap",
});

export const dynamic = "force-dynamic";

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#1d1b18",
};

export async function generateMetadata() {
  const base = getCanonicalBase(process.env);
  const settings = await getStoreSettings();
  const siteName = settings.storeName || "Metal Canvas";
  const defaultTitle = `${siteName} — Decorative Metal Shelves, Art Pieces & Custom Metalwork in Pakistan`;
  const description =
    "Shop ready-made or 100% custom-crafted decorative metal shelves, steel & walnut wall racks, sculptures, tabletop art pieces, console & planter stands, laser-cut jali room partitions, Islamic calligraphy, clocks and weatherproof house name plates. Made in Lahore, delivered nationwide across Pakistan.";

  const googleVerify =
    process.env.GOOGLE_SITE_VERIFICATION?.trim() || "WPfyzk_h3R-HBksakek8kJXzNirA9rOvKAGXZNFLQnc";
  const bingVerify = process.env.BING_SITE_VERIFICATION?.trim();

  return {
    metadataBase: new URL(base),
    title: {
      default: defaultTitle,
      template: `%s · ${siteName}`,
    },
    description,
    applicationName: siteName,
    keywords: [
      "Metal Canvas",
      "decorative metal shelves Pakistan",
      "steel and wood wall shelves Lahore",
      "custom metal fabrication Pakistan",
      "laser cut jali room partition Pakistan",
      "Islamic metal wall art Pakistan",
      "house name plates steel Pakistan",
      "metal tabletop sculptures Lahore",
      "console and planter stands Pakistan",
      "custom metal decor online Pakistan",
      "floating steel walnut shelves",
    ],
    authors: [{ name: siteName, url: base }],
    creator: siteName,
    publisher: siteName,
    alternates: {
      canonical: "/",
      types: {
        "text/markdown": `${base}/llms.txt`,
      },
    },
    openGraph: {
      type: "website",
      locale: "en_PK",
      url: base,
      siteName,
      title: defaultTitle,
      description,
      images: [
        {
          url: "/images/metal_shelf.jpg",
          width: 1200,
          height: 800,
          alt: `${siteName} — Handcrafted Decorative Metal Shelves & Custom Metalwork in Pakistan`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: defaultTitle,
      description,
      images: ["/images/metal_shelf.jpg"],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    ...(googleVerify ? { verification: { google: googleVerify } } : {}),
    ...(bingVerify ? { other: { "msvalidate.01": bingVerify } } : {}),
  };
}

export default async function RootLayout({ children }) {
  const [settings, content] = await Promise.all([getStoreSettings(), getSiteContent()]);
  const themeVars = themeStyleFor(content);
  const base = getCanonicalBase(process.env);
  const globalSchemas = buildOrganizationAndWebsiteLd({ settings, baseUrl: base });

  return (
    <html lang="en-PK" className={`${fraunces.variable} ${manrope.variable}`} style={themeVars} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://res.cloudinary.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://res.cloudinary.com" />
      </head>
      <body suppressHydrationWarning>
        {globalSchemas.map((schema, i) => (
          <JsonLd key={i} data={schema} />
        ))}
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <WishlistProvider>
          <CartProvider shippingThreshold={settings.freeShippingThreshold} shippingFee={settings.shippingFee}>
            <Header />
            <main id="main-content" tabIndex={-1}>
              {children}
            </main>
            <Footer />
          </CartProvider>
        </WishlistProvider>
      </body>
    </html>
  );
}

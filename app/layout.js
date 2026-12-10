import {
  DM_Sans,
  Fraunces,
  Inter,
  Manrope,
  Montserrat,
  Open_Sans,
  Plus_Jakarta_Sans,
  Poppins,
} from "next/font/google";
import { preconnect, prefetchDNS } from "react-dom";
import "./globals.css";
import { getStoreSettings } from "@/lib/settings";
import { getSiteContent, themeStyleFor } from "@/lib/site-content";
import { buildOrganizationAndWebsiteLd, getCanonicalBase } from "@/lib/seo";
import { CartProvider } from "@/components/CartProvider";
import { WishlistProvider } from "@/components/WishlistProvider";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import JsonLd from "@/components/JsonLd";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});
const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  display: "swap",
});
const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
  display: "swap",
});
const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});
const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
  display: "swap",
});
const openSans = Open_Sans({
  variable: "--font-open-sans",
  subsets: ["latin"],
  display: "swap",
});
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

const FONT_VARS_CLASS = [
  inter.variable,
  plusJakarta.variable,
  dmSans.variable,
  poppins.variable,
  montserrat.variable,
  openSans.variable,
  fraunces.variable,
  manrope.variable,
].join(" ");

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
  const host = base.replace(/^https?:\/\/(www\.)?/i, "");
  const defaultTitle = `${siteName} — Official Store | Metal Shelves & Custom Decor`;
  const description =
    `Official website of ${siteName} (www.${host}) — Pakistan's handcrafted metal shelves, steel & wood wall racks, furniture, home decor, and 100% custom metalwork delivered nationwide.`;

  const googleVerify =
    settings.googleVerification ||
    process.env.GOOGLE_SITE_VERIFICATION?.trim() ||
    "WPfyzk_h3R-HBksakek8kJXzNirA9rOvKAGXZNFLQnc";
  const bingVerify = settings.bingVerification || process.env.BING_SITE_VERIFICATION?.trim() || "";

  return {
    metadataBase: new URL(base),
    title: {
      default: defaultTitle,
      template: `%s | ${siteName}`,
    },
    description,
    applicationName: siteName,
    keywords: [
      "Metal Canvas",
      "Metal Canvas official",
      "Metal Canvas store",
      "MetalCanvas",
      "Metal Canvas Pakistan",
      "metalcanvas.me",
      "www.metalcanvas.me",
      "Metal Canvas shelves",
      "Metal Canvas wall art",
      "Metal Canvas custom metalwork",
      "decorative metal shelves Pakistan",
      "steel and wood wall shelves Pakistan",
      "custom metal fabrication Pakistan",
      "laser cut jali room partition Pakistan",
      "Islamic metal wall art Pakistan",
      "house name plates steel Pakistan",
      "metal furniture and racks Pakistan",
      "custom metal decor online Pakistan",
    ],
    authors: [{ name: siteName, url: base }],
    creator: siteName,
    publisher: siteName,
    alternates: {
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
          alt: `${siteName} — Official Handcrafted Metal Shelves & Custom Metalwork Store Pakistan`,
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
    ...(googleVerify
      ? {
          verification: {
            google: googleVerify,
            ...(bingVerify ? { other: { "msvalidate.01": bingVerify } } : {}),
          },
        }
      : {}),
    other: {
      ...(bingVerify ? { "msvalidate.01": bingVerify } : {}),
      bingbot: "index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1",
    },
  };
}

export default async function RootLayout({ children }) {
  preconnect("https://res.cloudinary.com", { crossOrigin: "anonymous" });
  prefetchDNS("https://res.cloudinary.com");
  const [settings, content] = await Promise.all([getStoreSettings(), getSiteContent()]);
  const themeVars = themeStyleFor(content);
  const base = getCanonicalBase(process.env);
  const globalSchemas = buildOrganizationAndWebsiteLd({ settings, content, baseUrl: base });

  return (
    <html lang="en-PK" className={FONT_VARS_CLASS} style={themeVars} suppressHydrationWarning>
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

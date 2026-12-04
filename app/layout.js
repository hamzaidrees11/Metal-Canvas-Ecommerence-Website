import { Fraunces, Manrope } from "next/font/google";
import "./globals.css";
import { getStoreSettings } from "@/lib/settings";
import { getSiteContent, themeStyleFor } from "@/lib/site-content";
import { CartProvider } from "@/components/CartProvider";
import { WishlistProvider } from "@/components/WishlistProvider";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], axes: ["opsz"] });
const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"] });

export const dynamic = "force-dynamic";

export const metadata = {
  title: {
    default: "Metal Canvas — Decorative Metal Shelves, Art Pieces & Custom Metalwork in Pakistan",
    template: "%s · Metal Canvas",
  },
  description:
    "Shop ready-made or custom-crafted decorative metal shelves, sculptures, tabletop art pieces, planter & console stands, jali partitions, calligraphy, clocks and name plates. Made in Lahore, delivered nationwide.",
};

export default async function RootLayout({ children }) {
  const [settings, content] = await Promise.all([getStoreSettings(), getSiteContent()]);
  const themeVars = themeStyleFor(content);

  return (
    <html lang="en" className={`${fraunces.variable} ${manrope.variable}`} style={themeVars} suppressHydrationWarning>
      <body suppressHydrationWarning>
        <WishlistProvider>
          <CartProvider shippingThreshold={settings.freeShippingThreshold} shippingFee={settings.shippingFee}>
            <Header />
            <main>{children}</main>
            <Footer />
          </CartProvider>
        </WishlistProvider>
      </body>
    </html>
  );
}

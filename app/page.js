import { findHomeCatalog, getCategoryTree } from "@/lib/catalog";
import { getStoreSettings } from "@/lib/settings";
import { getSiteContent } from "@/lib/site-content";
import { buildHomeWebPageLd, getCanonicalBase } from "@/lib/seo";
import HomeCatalogSection from "@/components/HomeCatalogSection";
import HeroShowcase from "@/components/HeroShowcase";
import JsonLd from "@/components/JsonLd";
import { CashIcon, ShieldIcon, SparkIcon, TruckIcon } from "@/components/Icons";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const base = getCanonicalBase(process.env);
  const settings = await getStoreSettings();
  const siteName = settings.storeName || "Metal Canvas";
  const host = base.replace(/^https?:\/\/(www\.)?/i, "");
  const title = `${siteName} — Official Store | Metal Shelves & Custom Decor`;
  const description =
    `Official website of ${siteName} (www.${host}) — shop ready-made and 100% custom handcrafted metal shelves, steel & wood wall racks, furniture, home decor, and bespoke metalwork with nationwide delivery across Pakistan.`;

  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical: "/",
      languages: {
        "en-PK": "/",
        en: "/",
        "x-default": "/",
      },
    },
    openGraph: {
      title,
      description,
      url: base,
      siteName,
      type: "website",
      locale: "en_PK",
    },
  };
}

const TRUST_ICONS = [SparkIcon, TruckIcon, CashIcon, ShieldIcon];

export default async function HomePage() {
  const [serializableProducts, settings, content] = await Promise.all([
    findHomeCatalog(),
    getStoreSettings(),
    getSiteContent(),
  ]);
  const browseCategories = settings.showBrowseCategories
    ? ((await getCategoryTree())?.activeRoots || []).map((r) => ({
        id: r.id,
        name: r.name,
        slug: r.slug,
        totalProducts: r.totalProducts ?? 0,
        children: (r.children || []).map((ch) => ({
          id: ch.id,
          name: ch.name,
          slug: ch.slug,
          count: ch._count?.products ?? 0,
        })),
      }))
    : [];

  const base = getCanonicalBase(process.env);
  const homeWebPageLd = buildHomeWebPageLd({ settings, content, baseUrl: base });

  return (
    <>
      <JsonLd data={homeWebPageLd} />
      {content.hero.show && (
        <HeroShowcase hero={content.hero} storeName={settings.storeName} />
      )}

      {content.trust.show && Array.isArray(content.trust.items) && (
        <section className="trust" aria-label="Why shop with us">
          <div className="container trust-grid">
            {content.trust.items.map((item, idx) => {
              const Icon = TRUST_ICONS[idx % TRUST_ICONS.length];
              return (
                <div className="trust-item" key={idx}>
                  <Icon size={26} />
                  <div>
                    <strong>{item.title}</strong>
                    <span>{item.subtitle}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {(content.bestsellersSection.show || content.categoriesSection.show) && serializableProducts.length > 0 && (
        <HomeCatalogSection
          eyebrow={content.bestsellersSection.eyebrow}
          heading={content.bestsellersSection.heading}
          subCategories={[]}
          products={serializableProducts}
          noTopPadding={false}
          showBrowseCategories={Boolean(settings.showBrowseCategories)}
          browseCategories={browseCategories}
        />
      )}
    </>
  );
}

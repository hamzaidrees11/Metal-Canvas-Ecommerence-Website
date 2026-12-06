import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { findProducts, getCategoryTree } from "@/lib/catalog";
import { getStoreSettings } from "@/lib/settings";
import { getSiteContent } from "@/lib/site-content";
import { optimizeImageUrl } from "@/lib/store";
import HomeCatalogSection from "@/components/HomeCatalogSection";
import { ArrowIcon, CashIcon, ShieldIcon, SparkIcon, TruckIcon } from "@/components/Icons";

export const dynamic = "force-dynamic";

const TRUST_ICONS = [SparkIcon, TruckIcon, CashIcon, ShieldIcon];

export default async function HomePage() {
  const [allProducts, { roots }, settings, content, reviews] = await Promise.all([
    findProducts({ sort: "newest" }),
    getCategoryTree(),
    getStoreSettings(),
    getSiteContent(),
    prisma.review.findMany({
      where: { approved: true, rating: { gte: 4 } },
      include: { product: { select: { name: true, slug: true } } },
      orderBy: { createdAt: "desc" },
      take: 3,
    }),
  ]);

  const readyRoot = roots.find((r) => r.slug === "ready-made") || roots[0];
  const showcaseCats = readyRoot?.children?.length ? readyRoot.children : roots;

  // Sort featured designs first while keeping every active product available for sub-category filtering
  const sortedProducts = [...allProducts].sort((a, b) => Number(b.featured) - Number(a.featured));
  const serializableProducts = sortedProducts.map((p) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    price: p.price,
    comparePrice: p.comparePrice,
    image: p.image,
    images: p.images,
    variants: p.variants,
    stock: p.stock,
    customizable: p.customizable,
    category: p.category
      ? {
          id: p.category.id,
          name: p.category.name,
          slug: p.category.slug,
          parentSlug: p.category.parent?.slug || null,
        }
      : null,
    reviews: Array.isArray(p.reviews) ? p.reviews.map((r) => ({ rating: r.rating })) : [],
  }));

  const serializableSubCats = showcaseCats.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    count: c._count?.products ?? 0,
  }));

  return (
    <>
      {content.hero.show && (
        <section className="hero">
          <img
            className="hero-img"
            src={optimizeImageUrl(content.hero.image || "/images/metal_shelf.jpg", 1600)}
            alt={settings.storeName}
            fetchPriority="high"
            decoding="async"
          />
          <div className="container">
            <div className="hero-content">
              {content.hero.eyebrow && <span className="eyebrow fade-up">{content.hero.eyebrow}</span>}
              <h1 className="fade-up d1">
                {content.hero.headingBefore}{" "}
                {content.hero.headingItalic && <em>{content.hero.headingItalic}</em>}{" "}
                {content.hero.headingAfter}
              </h1>
              {content.hero.subtitle && <p className="fade-up d2">{content.hero.subtitle}</p>}
              <div className="hero-actions fade-up d3">
                {content.hero.primaryCtaText && (
                  <Link href={content.hero.primaryCtaHref || "/shop?category=ready-made"} className="btn btn-brass" id="hero-shop">
                    {content.hero.primaryCtaText} <ArrowIcon size={18} />
                  </Link>
                )}
                {content.hero.secondaryCtaText && (
                  <Link href={content.hero.secondaryCtaHref || "/custom-design"} className="btn btn-ghost" id="hero-custom">
                    {content.hero.secondaryCtaText}
                  </Link>
                )}
              </div>
              {Array.isArray(content.hero.stats) && content.hero.stats.length > 0 && (
                <div className="hero-stats fade-up d3">
                  {content.hero.stats.map((st, idx) => (
                    <div key={idx}>
                      <strong>{st.value}</strong>
                      <span>{st.label}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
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

      {content.dualShowcase.show && (
        <section className="section">
          <div className="container">
            <div className="section-head">
              <div>
                <span className="eyebrow">{content.dualShowcase.eyebrow}</span>
                <h2>{content.dualShowcase.heading}</h2>
              </div>
            </div>
            <div className="dual-grid">
              <article className="dual-card">
                <div className="dual-card-media">
                  <img src={content.dualShowcase.readyCard.image || "/images/console_stand.jpg"} alt={content.dualShowcase.readyCard.title} loading="lazy" />
                </div>
                <div className="dual-card-body">
                  <div>
                    <span className="eyebrow">{content.dualShowcase.readyCard.eyebrow}</span>
                    <h3 style={{ marginTop: "0.35rem" }}>{content.dualShowcase.readyCard.title}</h3>
                    <p className="muted">{content.dualShowcase.readyCard.description}</p>
                  </div>
                  <div>
                    <Link href={content.dualShowcase.readyCard.buttonHref || "/shop?category=ready-made"} className="btn btn-sm">
                      {content.dualShowcase.readyCard.buttonText} <ArrowIcon size={16} />
                    </Link>
                  </div>
                </div>
              </article>

              <article className="dual-card dual-card-dark">
                <div className="dual-card-media">
                  <img src={content.dualShowcase.customCard.image || "/images/custom_craft.jpg"} alt={content.dualShowcase.customCard.title} loading="lazy" />
                </div>
                <div className="dual-card-body">
                  <div>
                    <span className="eyebrow" style={{ color: "var(--brass-light)" }}>
                      {content.dualShowcase.customCard.eyebrow}
                    </span>
                    <h3 style={{ marginTop: "0.35rem", color: "#fff" }}>{content.dualShowcase.customCard.title}</h3>
                    <p className="muted">{content.dualShowcase.customCard.description}</p>
                  </div>
                  <div>
                    <Link href={content.dualShowcase.customCard.buttonHref || "/custom-design"} className="btn btn-brass btn-sm">
                      {content.dualShowcase.customCard.buttonText} <ArrowIcon size={16} />
                    </Link>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>
      )}

      {(content.bestsellersSection.show || content.categoriesSection.show) && serializableProducts.length > 0 && (
        <HomeCatalogSection
          eyebrow={content.bestsellersSection.eyebrow}
          heading={content.bestsellersSection.heading}
          subCategories={content.categoriesSection.show ? serializableSubCats : []}
          products={serializableProducts}
          noTopPadding={Boolean(content.dualShowcase.show)}
        />
      )}

      {content.workshopSection.show && (
        <section className="section steel-section">
          <div className="container split" style={{ position: "relative" }}>
            <div className="split-media">
              <img src={content.workshopSection.image || "/images/partition_screen.jpg"} alt="Metal Canvas workshop" loading="lazy" />
            </div>
            <div>
              <span className="eyebrow">{content.workshopSection.eyebrow}</span>
              <h2 style={{ marginTop: "0.6rem", color: "hsl(36 30% 96%)" }}>{content.workshopSection.heading}</h2>
              <p className="lead" style={{ marginTop: "1rem" }}>{content.workshopSection.lead}</p>
              {Array.isArray(content.workshopSection.steps) && (
                <div className="steps">
                  {content.workshopSection.steps.map((step, idx) => (
                    <div className="step" key={idx}>
                      <div>
                        <h3>{step.title}</h3>
                        <p>{step.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div style={{ marginTop: "1.5rem", display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
                {content.workshopSection.primaryBtnText && (
                  <Link href={content.workshopSection.primaryBtnHref || "/custom-design"} className="btn btn-brass btn-sm">
                    {content.workshopSection.primaryBtnText}
                  </Link>
                )}
                {content.workshopSection.secondaryBtnText && (
                  <Link
                    href={content.workshopSection.secondaryBtnHref || "/about"}
                    className="btn btn-ghost btn-sm"
                    style={{ color: "#fff", borderColor: "rgba(255,255,255,0.3)" }}
                  >
                    {content.workshopSection.secondaryBtnText}
                  </Link>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {content.reviewsSection.show && reviews.length > 0 && (
        <section className="section">
          <div className="container">
            <div className="section-head">
              <div>
                <span className="eyebrow">{content.reviewsSection.eyebrow}</span>
                <h2>{content.reviewsSection.heading}</h2>
              </div>
            </div>
            <div className="quotes">
              {reviews.map((r) => (
                <figure className="quote" key={r.id} style={{ margin: 0 }}>
                  <span className="stars" aria-label={`${r.rating} out of 5 stars`}>
                    {"★".repeat(r.rating)}
                  </span>
                  <blockquote>“{r.comment}”</blockquote>
                  <figcaption>
                    <strong>{r.name}</strong>
                    {r.city || "Pakistan"}
                    {r.product && (
                      <div style={{ marginTop: "0.2rem", fontSize: "0.8rem" }}>
                        <Link href={`/product/${r.product.slug}`} className="link">
                          {r.product.name}
                        </Link>
                      </div>
                    )}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      {content.ctaBand.show && (
        <section className="container" style={{ paddingBottom: "1rem" }}>
          <div className="cta-band">
            <div>
              <span className="eyebrow" style={{ color: "var(--brass-light)" }}>{content.ctaBand.eyebrow}</span>
              <h2 style={{ marginTop: "0.5rem" }}>{content.ctaBand.heading}</h2>
              <p>{content.ctaBand.description}</p>
            </div>
            <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
              {content.ctaBand.buttonText && (
                <Link className="btn btn-brass" href={content.ctaBand.buttonHref || "/custom-design"}>
                  {content.ctaBand.buttonText}
                </Link>
              )}
              {content.ctaBand.showTrackButton !== false && (
                <Link
                  className="btn btn-ghost"
                  style={{ color: "#fff", borderColor: "rgba(255,255,255,0.35)" }}
                  href="/track"
                  id="cta-track"
                >
                  Track Order &amp; Quotes
                </Link>
              )}
            </div>
          </div>
        </section>
      )}
    </>
  );
}

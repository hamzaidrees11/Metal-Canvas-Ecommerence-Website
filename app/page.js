import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { findProducts, getCategories } from "@/lib/catalog";
import { getStoreSettings } from "@/lib/settings";
import { formatPKR } from "@/lib/store";
import ProductCard from "@/components/ProductCard";
import { ArrowIcon, CashIcon, ShieldIcon, SparkIcon, TruckIcon } from "@/components/Icons";

export const dynamic = "force-dynamic";

const FALLBACK_CAT_IMAGES = {
  "decorative-shelves": "/images/metal_shelf.jpg",
  "stands-decor": "/images/tabletop_decor.jpg",
  "partitions-screens": "/images/partition_screen.jpg",
  "islamic-art": "/images/calligraphy_gold.jpg",
  "metal-prints": "/images/metal_print_k2.jpg",
  "wall-sculptures": "/images/tree_of_life.jpg",
  clocks: "/images/metal_clock.jpg",
  "name-plates": "/images/name_plate.jpg",
};

export default async function HomePage() {
  const [featured, categories, settings, reviews] = await Promise.all([
    findProducts({ featured: true }),
    getCategories(),
    getStoreSettings(),
    prisma.review.findMany({
      where: { approved: true, rating: { gte: 4 } },
      include: { product: { select: { name: true, slug: true } } },
      orderBy: { createdAt: "desc" },
      take: 3,
    }),
  ]);

  return (
    <>
      <section className="hero">
        <img
          className="hero-img"
          src="/images/metal_shelf.jpg"
          alt="Handcrafted steel and walnut decorative floating shelf by Metal Canvas"
        />
        <div className="container">
          <div className="hero-content">
            <span className="eyebrow fade-up">Lahore Metal Craft Studio · Ready-Made &amp; Custom</span>
            <h1 className="fade-up d1">
              Shelves, art pieces &amp; decor — <em>forged</em> for your space.
            </h1>
            <p className="fade-up d2">
              Not just wall frames — we craft decorative floating shelves, tabletop sculptures, planter &amp; console
              stands, jali room partitions, calligraphy, and 100% custom metal designs made to your exact dimensions.
            </p>
            <div className="hero-actions fade-up d3">
              <Link href="/shop" className="btn btn-brass" id="hero-shop">
                Shop ready-made designs <ArrowIcon size={18} />
              </Link>
              <Link href="/custom-design" className="btn btn-ghost" id="hero-custom">
                Order a custom design
              </Link>
            </div>
            <div className="hero-stats fade-up d3">
              <div>
                <strong>12,000+</strong>
                <span>Pieces crafted</span>
              </div>
              <div>
                <strong>4.9 / 5</strong>
                <span>Customer rating</span>
              </div>
              <div>
                <strong>120+</strong>
                <span>Cities delivered</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="trust" aria-label="Why shop with us">
        <div className="container trust-grid">
          <div className="trust-item">
            <SparkIcon size={26} />
            <div>
              <strong>Ready-made &amp; custom</strong>
              <span>Order catalog or your own design</span>
            </div>
          </div>
          <div className="trust-item">
            <TruckIcon size={26} />
            <div>
              <strong>Nationwide delivery</strong>
              <span>Free over {formatPKR(settings.freeShippingThreshold)}</span>
            </div>
          </div>
          <div className="trust-item">
            <CashIcon size={26} />
            <div>
              <strong>Cash on Delivery</strong>
              <span>Or JazzCash, Easypaisa, bank</span>
            </div>
          </div>
          <div className="trust-item">
            <ShieldIcon size={26} />
            <div>
              <strong>Rust-proof steel</strong>
              <span>1-year finish warranty</span>
            </div>
          </div>
        </div>
      </section>

      {/* Two Ways to Order: Ready-Made Designs vs Custom Design Studio */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">Two ways to order</span>
              <h2>Pick a ready design — or build your own</h2>
            </div>
          </div>
          <div className="dual-grid">
            <article className="dual-card">
              <div className="dual-card-media">
                <img src="/images/console_stand.jpg" alt="Ready-made metal shelves and stands" loading="lazy" />
              </div>
              <div className="dual-card-body">
                <div>
                  <span className="eyebrow">Option 01 · Ready-made catalog</span>
                  <h3 style={{ marginTop: "0.35rem" }}>Shop ready-made designs</h3>
                  <p className="muted">
                    Choose from our tested collection of decorative shelves, sculptural art pieces, planter &amp; console
                    stands, partitions, clocks, calligraphy, and name plates — select your size &amp; finish and check out
                    in minutes.
                  </p>
                </div>
                <div>
                  <Link href="/shop" className="btn btn-sm">
                    Browse ready-made collection <ArrowIcon size={16} />
                  </Link>
                </div>
              </div>
            </article>

            <article className="dual-card dual-card-dark">
              <div className="dual-card-media">
                <img src="/images/custom_craft.jpg" alt="Custom metal craft studio workbench" loading="lazy" />
              </div>
              <div className="dual-card-body">
                <div>
                  <span className="eyebrow" style={{ color: "var(--brass-light)" }}>Option 02 · Bespoke fabrication</span>
                  <h3 style={{ marginTop: "0.35rem", color: "#fff" }}>Submit your custom design</h3>
                  <p className="muted">
                    Have a Pinterest photo, hand sketch, or exact wall/room size for a decorative shelf, jali divider,
                    tabletop sculpture, display stand, or business sign? Upload your idea and get a free digital proof
                    &amp; PKR quote within 24 hours.
                  </p>
                </div>
                <div>
                  <Link href="/custom-design" className="btn btn-brass btn-sm">
                    Open Custom Design Studio <ArrowIcon size={16} />
                  </Link>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">What we craft</span>
              <h2>Browse by category</h2>
            </div>
            <Link href="/shop" className="link">
              View all products
            </Link>
          </div>
          <div className="cat-grid">
            {categories.map((c) => (
              <Link key={c.id} href={`/shop?category=${c.slug}`} className="cat-card" id={`cat-${c.slug}`}>
                <img src={c.image || FALLBACK_CAT_IMAGES[c.slug] || "/images/metal_shelf.jpg"} alt="" loading="lazy" />
                <div className="cat-card-body">
                  <h3>{c.name}</h3>
                  <span>
                    {c._count.products} {c._count.products === 1 ? "design" : "designs"}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">Ready-made bestsellers</span>
              <h2>Shelves, sculptures, stands &amp; statement pieces</h2>
            </div>
            <Link href="/shop" className="link">
              See full catalog
            </Link>
          </div>
          <div className="product-grid">
            {featured.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </div>
      </section>

      <section className="section steel-section">
        <div className="container split" style={{ position: "relative" }}>
          <div className="split-media">
            <img src="/images/partition_screen.jpg" alt="Laser-cut geometric steel partition crafted in Lahore" loading="lazy" />
          </div>
          <div>
            <span className="eyebrow">The workshop</span>
            <h2 style={{ marginTop: "0.6rem", color: "hsl(36 30% 96%)" }}>From sketch or photo to forged steel</h2>
            <p className="lead" style={{ marginTop: "1rem" }}>
              Whether it&apos;s a floating walnut-and-steel shelf, a room divider, a sculptural centerpiece, or custom
              wall art — every piece is cut, welded, and finished in-house in Lahore.
            </p>
            <div className="steps">
              <div className="step">
                <div>
                  <h3>CAD &amp; artisan design</h3>
                  <p>We turn your measurements, sketches, or reference photos into clean laser-cut &amp; weldable blueprints.</p>
                </div>
              </div>
              <div className="step">
                <div>
                  <h3>Precision cutting &amp; fabrication</h3>
                  <p>Fibre lasers, clean TIG/MIG welds, and solid kiln-dried walnut or oak paired with heavy-gauge steel.</p>
                </div>
              </div>
              <div className="step">
                <div>
                  <h3>Oven-baked finish &amp; safe crating</h3>
                  <p>Powder-coated matte black, brushed brass, or antique copper — foam-crated for nationwide delivery.</p>
                </div>
              </div>
            </div>
            <div style={{ marginTop: "1.5rem", display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
              <Link href="/custom-design" className="btn btn-brass btn-sm">
                Start a custom design
              </Link>
              <Link href="/about" className="btn btn-ghost btn-sm" style={{ color: "#fff", borderColor: "rgba(255,255,255,0.3)" }}>
                Read our story
              </Link>
            </div>
          </div>
        </div>
      </section>

      {reviews.length > 0 && (
        <section className="section">
          <div className="container">
            <div className="section-head">
              <div>
                <span className="eyebrow">Verified reviews</span>
                <h2>What our customers say</h2>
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

      <section className="container" style={{ paddingBottom: "1rem" }}>
        <div className="cta-band">
          <div>
            <span className="eyebrow" style={{ color: "var(--brass-light)" }}>Custom Design Studio</span>
            <h2 style={{ marginTop: "0.5rem" }}>Need a custom shelf, stand, partition or art piece?</h2>
            <p>
              Upload your reference photo or sketch with dimensions — we&apos;ll send a free digital drawing &amp; quote
              on WhatsApp within 24 hours.
            </p>
          </div>
          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
            <Link className="btn btn-brass" href="/custom-design">
              Submit custom design
            </Link>
            <a
              className="btn btn-ghost"
              style={{ color: "#fff", borderColor: "rgba(255,255,255,0.35)" }}
              href={`https://wa.me/${settings.whatsapp}`}
              target="_blank"
              rel="noreferrer"
              id="cta-whatsapp"
            >
              Chat on WhatsApp
            </a>
          </div>
        </div>
      </section>
    </>
  );
}

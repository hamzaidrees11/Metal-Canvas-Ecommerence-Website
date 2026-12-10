import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { findRelatedProducts, getProductBySlug } from "@/lib/catalog";
import { getCurrentUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import { getReviewEligibility } from "@/lib/reviews";
import { formatPKR, isValidPakPhone, parseProductImages, parseProductMedia, parseProductVariants } from "@/lib/store";
import { stripDescriptionMarkdown } from "@/lib/description-format";
import { absoluteMediaUrl, buildBreadcrumbLd, buildProductLd, getCanonicalBase } from "@/lib/seo";
import ProductDetailClient from "@/components/ProductDetailClient";
import ProductReviews from "@/components/ProductReviews";
import ProductCard from "@/components/ProductCard";
import JsonLd from "@/components/JsonLd";

export const dynamic = "force-dynamic";

async function getProduct(slug) {
  return getProductBySlug(slug);
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) return { title: "Product not found", robots: { index: false } };
  const base = getCanonicalBase(process.env);
  const canonical = `/product/${encodeURIComponent(product.slug)}`;
  const plainDesc = stripDescriptionMarkdown(product.description);
  const desc = `${plainDesc.slice(0, 145)} — ${formatPKR(product.price)} · ${product.material}. Nationwide delivery across Pakistan.`;
  const img = absoluteMediaUrl(product.image, base);
  return {
    title: product.name,
    description: desc,
    alternates: { canonical },
    openGraph: {
      type: "website",
      url: `${base}${canonical}`,
      title: `${product.name} — ${formatPKR(product.price)}`,
      description: desc,
      images: [{ url: img, alt: product.name }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${product.name} — ${formatPKR(product.price)}`,
      description: desc,
      images: [img],
    },
  };
}

export default async function ProductPage({ params }) {
  const { slug } = await params;
  const [product, user, settings] = await Promise.all([getProduct(slug), getCurrentUser(), getStoreSettings()]);
  if (!product) notFound();

  const [related, savedCards, reviewEligibility] = await Promise.all([
    findRelatedProducts(product.categoryId, product.id, product.category.parent?.id || null),
    user
      ? prisma.savedCard.findMany({
          where: { userId: user.id },
          select: { id: true, holderName: true, brand: true, last4: true, expMonth: true, expYear: true, isDefault: true },
          orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
        })
      : Promise.resolve([]),
    getReviewEligibility(prisma, { user, productId: product.id }).catch(() => ({
      canReview: false,
      status: user ? "not_purchased" : "login_required",
      message: null,
    })),
  ]);

  const defaultCard = savedCards.find((c) => c.isDefault) || savedCards[0] || null;
  const hasAddress = Boolean(user?.address && user?.city && user?.province && isValidPakPhone(user?.phone));

  const images = parseProductImages(product);
  const media = parseProductMedia(product);
  const variants = parseProductVariants(product.variants);
  const reviewCount = product.reviews.length;
  const avgRating =
    reviewCount > 0 ? (product.reviews.reduce((s, r) => s + r.rating, 0) / reviewCount).toFixed(1) : null;

  const base = getCanonicalBase(process.env);
  const productLd = buildProductLd({
    product,
    images,
    variants,
    reviews: product.reviews,
    settings,
    baseUrl: base,
  });
  const breadcrumbItems = [
    { name: "Home", path: "/" },
    ...(product.category.parent
      ? [{ name: product.category.parent.name, path: `/shop?category=${encodeURIComponent(product.category.parent.slug)}` }]
      : []),
    { name: product.category.name, path: `/shop?category=${encodeURIComponent(product.category.slug)}` },
    { name: product.name, path: `/product/${encodeURIComponent(product.slug)}` },
  ];

  return (
    <div className="container">
      <JsonLd data={productLd} />
      <JsonLd data={buildBreadcrumbLd(breadcrumbItems, base)} />
      <ProductDetailClient
        product={{
          id: product.id,
          slug: product.slug,
          name: product.name,
          description: product.description,
          price: product.price,
          comparePrice: product.comparePrice,
          image: product.image,
          material: product.material,
          size: product.size,
          availability: product.availability || "ready-made",
          materials: product.materials || "[]",
          colors: product.colors || "[]",
          placement: product.placement || "[]",
          rooms: product.rooms || "[]",
          sizeBucket: product.sizeBucket || "Medium",
          stock: product.stock,
          customizable: product.customizable,
          customPrompt: product.customPrompt,
          allowCod: Boolean(product.allowCod),
          category: {
            name: product.category.name,
            slug: product.category.slug,
            parent: product.category.parent
              ? { name: product.category.parent.name, slug: product.category.parent.slug }
              : null,
          },
        }}
        images={media}
        variants={variants}
        avgRating={avgRating}
        reviewCount={reviewCount}
        freeShippingThreshold={settings.freeShippingThreshold}
        shippingFee={settings.shippingFee}
        cardPaymentEnabled={Boolean(settings.cardPaymentEnabled)}
        expressProfile={
          user
            ? {
                loggedIn: true,
                ready: Boolean(settings.cardPaymentEnabled && hasAddress && defaultCard),
                name: user.name,
                email: user.email,
                phone: user.phone || "",
                address: user.address || "",
                city: user.city || "",
                province: user.province || "Punjab",
                postalCode: user.postalCode || "",
                defaultCard: settings.cardPaymentEnabled ? defaultCard : null,
                savedCards: settings.cardPaymentEnabled ? savedCards : [],
              }
            : null
        }
      />

      <ProductReviews
        productId={product.id}
        productSlug={product.slug}
        initialReviews={product.reviews.map((r) => ({
          id: r.id,
          name: r.name,
          city: r.city,
          rating: r.rating,
          comment: r.comment,
          verifiedPurchase: r.verifiedPurchase !== false,
          createdAt: new Date(r.createdAt).toISOString(),
        }))}
        user={user ? { name: user.name, city: user.city || "" } : null}
        eligibility={{
          canReview: Boolean(reviewEligibility.canReview),
          status: reviewEligibility.status,
          message: reviewEligibility.message || "",
        }}
      />

      {related.length > 0 && (
        <section className="section">
          <div className="section-head">
            <div>
              <span className="eyebrow">Complete the Look</span>
              <h2>Related &amp; Complementary Metal Pieces</h2>
            </div>
            <Link href="/shop" className="link">
              View all products →
            </Link>
          </div>
          <div className="product-grid">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

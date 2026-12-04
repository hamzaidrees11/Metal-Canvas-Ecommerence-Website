import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/settings";
import { isValidPakPhone, parseProductImages, parseProductVariants } from "@/lib/store";
import ProductDetailClient from "@/components/ProductDetailClient";
import ProductReviews from "@/components/ProductReviews";
import ProductCard from "@/components/ProductCard";

export const dynamic = "force-dynamic";

async function getProduct(slug) {
  return prisma.product.findFirst({
    where: { slug, active: true },
    include: {
      category: { include: { parent: true } },
      reviews: { where: { approved: true }, orderBy: { createdAt: "desc" } },
    },
  });
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) return { title: "Product not found" };
  return { title: product.name, description: product.description.slice(0, 155) };
}

export default async function ProductPage({ params }) {
  const { slug } = await params;
  const [product, user, settings] = await Promise.all([getProduct(slug), getCurrentUser(), getStoreSettings()]);
  if (!product) notFound();

  const [related, savedCards] = await Promise.all([
    prisma.product.findMany({
      where: { categoryId: product.categoryId, active: true, NOT: { id: product.id } },
      include: {
        category: true,
        reviews: { where: { approved: true }, select: { rating: true } },
      },
      take: 4,
    }),
    user
      ? prisma.savedCard.findMany({
          where: { userId: user.id },
          select: { id: true, holderName: true, brand: true, last4: true, expMonth: true, expYear: true, isDefault: true },
          orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
        })
      : Promise.resolve([]),
  ]);

  const defaultCard = savedCards.find((c) => c.isDefault) || savedCards[0] || null;
  const hasAddress = Boolean(user?.address && user?.city && user?.province && isValidPakPhone(user?.phone));

  const images = parseProductImages(product);
  const variants = parseProductVariants(product.variants);
  const reviewCount = product.reviews.length;
  const avgRating =
    reviewCount > 0 ? (product.reviews.reduce((s, r) => s + r.rating, 0) / reviewCount).toFixed(1) : null;

  return (
    <div className="container">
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
          stock: product.stock,
          customizable: product.customizable,
          customPrompt: product.customPrompt,
          category: {
            name: product.category.name,
            slug: product.category.slug,
            parent: product.category.parent
              ? { name: product.category.parent.name, slug: product.category.parent.slug }
              : null,
          },
        }}
        images={images}
        variants={variants}
        avgRating={avgRating}
        reviewCount={reviewCount}
        freeShippingThreshold={settings.freeShippingThreshold}
        shippingFee={settings.shippingFee}
        expressProfile={
          user
            ? {
                loggedIn: true,
                ready: Boolean(hasAddress && defaultCard),
                name: user.name,
                email: user.email,
                phone: user.phone || "",
                address: user.address || "",
                city: user.city || "",
                province: user.province || "Punjab",
                postalCode: user.postalCode || "",
                defaultCard,
                savedCards,
              }
            : null
        }
      />

      <ProductReviews
        productId={product.id}
        initialReviews={product.reviews.map((r) => ({
          id: r.id,
          name: r.name,
          city: r.city,
          rating: r.rating,
          comment: r.comment,
          createdAt: r.createdAt.toISOString(),
        }))}
        user={user ? { name: user.name, city: user.city || "" } : null}
      />

      {related.length > 0 && (
        <section className="section">
          <div className="section-head">
            <div>
              <span className="eyebrow">You may also like</span>
              <h2>More from {product.category.name}</h2>
            </div>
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

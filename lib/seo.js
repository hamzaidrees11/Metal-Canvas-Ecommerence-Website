// Pure SEO & AI Search (GEO/AEO) structured data (Schema.org JSON-LD) helpers.
// Safe to unit-test offline without database or server-only imports.

import { CUSTOM_FINISHES, CUSTOM_ITEM_TYPES } from "./store.js";
import { resolveSiteUrl } from "./email-config.js";
import { stripDescriptionMarkdown } from "./description-format.js";

export function getCanonicalBase(env = process.env) {
  return resolveSiteUrl(env);
}

export function absoluteMediaUrl(src, baseUrl) {
  const base = String(baseUrl || "https://www.metalcanvas.me").replace(/\/$/, "");
  const s = String(src || "").trim();
  if (!s) return `${base}/images/metal_shelf.jpg`;
  if (/^https?:\/\//i.test(s)) return s;
  return `${base}${s.startsWith("/") ? s : `/${s}`}`;
}

export function extractSafeSocialLinks(social = null) {
  if (!social || typeof social !== "object") return [];
  const keys = [
    "googleBusinessUrl",
    "facebookUrl",
    "instagramUrl",
    "youtubeUrl",
    "tiktokUrl",
    "pinterestUrl",
  ];
  const out = [];
  for (const key of keys) {
    const raw = typeof social[key] === "string" ? social[key].trim() : "";
    if (!raw || !/^https?:\/\//i.test(raw)) continue;
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        out.push(parsed.toString());
      }
    } catch {}
  }
  return [...new Set(out)];
}

function parsePakistanAddress(rawCity = "") {
  const text = String(rawCity || "Lahore, Pakistan").trim();
  const lower = text.toLowerCase();
  const postalMatch = text.match(/\b(\d{5})\b/);
  const cleanedParts = text
    .split(",")
    .map((p) => p.replace(/\b\d{5}\b/g, "").replace(/\bpakistan\b/gi, "").trim())
    .filter(Boolean);
  const locality = cleanedParts[0] || "Lahore";

  let region = "Punjab";
  if (/haripur|peshawar|abbottabad|mardan|swat|bakka\s*purana|kpk|khyber/i.test(lower)) {
    region = "Khyber Pakhtunkhwa";
  } else if (/islamabad|ict\b/i.test(lower)) {
    region = "Islamabad Capital Territory";
  } else if (/karachi|hyderabad|sukkur|sindh/i.test(lower)) {
    region = "Sindh";
  } else if (/quetta|gwadar|balochistan/i.test(lower)) {
    region = "Balochistan";
  }

  return {
    "@type": "PostalAddress",
    addressLocality: locality,
    addressRegion: region,
    ...(postalMatch ? { postalCode: postalMatch[1] } : {}),
    addressCountry: "PK",
  };
}

export function buildOrganizationAndWebsiteLd({ settings, content = null, baseUrl }) {
  const base = String(baseUrl || "https://www.metalcanvas.me").replace(/\/$/, "");
  const host = base.replace(/^https?:\/\/(www\.)?/i, "");
  const name = settings?.storeName || "Metal Canvas";
  const email = settings?.email || "info@metalcanvas.me";
  const phone = settings?.phone || "+92 300 1234567";
  const city = settings?.city || "Pakistan";
  const customLogo = typeof content?.brand?.logoUrl === "string" ? content.brand.logoUrl.trim() : "";
  const logoUrl = customLogo ? absoluteMediaUrl(customLogo, base) : `${base}/images/metal_shelf.jpg`;
  const compactBrand = name.replace(/\s+/g, "");
  const wwwHost = host.startsWith("www.") ? host : `www.${host}`;
  const alternateNames = [
    ...new Set([compactBrand, `${name} Official`, `${name} Pakistan`, `${name} Studio`, host, wwwHost].filter((v) => v && v !== name)),
  ];
  const sameAs = extractSafeSocialLinks(content?.social);
  const disambiguatingDescription =
    `${name} (${wwwHost}) is Pakistan's official handcrafted metal home decor, metal shelves, furniture, and custom steel fabrication store — a physical metalwork workshop and e-commerce store, distinct from software or digital drawing applications.`;

  return [
    {
      "@context": "https://schema.org",
      "@type": ["Organization", "HomeGoodsStore", "LocalBusiness"],
      "@id": `${base}/#organization`,
      name,
      legalName: name,
      alternateName: alternateNames,
      identifier: base,
      url: base,
      slogan: "Handcrafted Metal Shelves, Home Decor & Custom Metalwork in Pakistan",
      disambiguatingDescription,
      logo: {
        "@type": "ImageObject",
        url: logoUrl,
        contentUrl: logoUrl,
      },
      brand: {
        "@type": "Brand",
        name,
        alternateName: [compactBrand, `${name} Pakistan`],
        disambiguatingDescription,
        url: base,
        logo: logoUrl,
      },
      image: [
        logoUrl,
        `${base}/images/metal_shelf.jpg`,
        `${base}/images/console_stand.jpg`,
        `${base}/images/partition_screen.jpg`,
        `${base}/images/custom_craft.jpg`,
      ].filter((v, idx, arr) => arr.indexOf(v) === idx),
      description:
        settings?.tagline ||
        "Metal Canvas — handcrafted decorative metal shelves, steel & walnut floating wall racks, sculptural art pieces, console & planter stands, laser-cut jali room partitions, Islamic metal calligraphy, clocks, and custom house name plates delivered nationwide across Pakistan.",
      email,
      telephone: phone,
      priceRange: "PKR 4,500 - PKR 60,000",
      currenciesAccepted: "PKR",
      paymentAccepted: "Credit Card, Debit Card, Cash on Delivery, Bank Transfer",
      address: parsePakistanAddress(city),
      areaServed: [
        { "@type": "Country", name: "Pakistan" },
        { "@type": "City", name: "Lahore" },
        { "@type": "City", name: "Karachi" },
        { "@type": "City", name: "Islamabad" },
        { "@type": "City", name: "Rawalpindi" },
        { "@type": "City", name: "Haripur" },
        { "@type": "City", name: "Peshawar" },
        { "@type": "City", name: "Faisalabad" },
        { "@type": "City", name: "Multan" },
        { "@type": "City", name: "Sialkot" },
        { "@type": "City", name: "Gujranwala" },
        { "@type": "City", name: "Quetta" },
      ],
      knowsAbout: [
        "Metal Canvas Home Decor Pakistan",
        "Decorative Metal Wall Shelves",
        "Steel and Solid Walnut Floating Shelves",
        "Custom Metal Fabrication in Pakistan",
        "Laser-Cut Geometric Jali Room Partitions",
        "Islamic Metal Wall Art & Calligraphy",
        "Weatherproof Steel House Name Plates",
        "Tabletop Metal Sculptures & Console Stands",
      ],
      ...(sameAs.length > 0 ? { sameAs } : {}),
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer service",
        email,
        telephone: phone,
        areaServed: "PK",
        availableLanguage: ["English", "Urdu"],
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${base}/#website`,
      name,
      alternateName: [...new Set([compactBrand, `${name} Official`, `${name} Pakistan`, host, wwwHost].filter((v) => v && v !== name))],
      url: base,
      description: disambiguatingDescription,
      publisher: { "@id": `${base}/#organization` },
      inLanguage: "en-PK",
      potentialAction: {
        "@type": "SearchAction",
        target: `${base}/shop?q={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    },
  ];
}

export function buildProductLd({ product, images = [], variants = [], reviews = [], settings, baseUrl }) {
  const base = String(baseUrl || "https://www.metalcanvas.me").replace(/\/$/, "");
  const productUrl = `${base}/product/${encodeURIComponent(product.slug)}`;
  const allImages = (images.length ? images : [product.image]).map((u) => absoluteMediaUrl(u, base));

  const prices = variants.length > 0 ? variants.map((v) => v.price) : [product.price];
  const lowPrice = Math.min(...prices);
  const highPrice = Math.max(...prices);
  const totalStock = variants.length > 0 ? variants.reduce((s, v) => s + (v.stock || 0), 0) : product.stock;
  const availability = totalStock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock";

  const shippingRate = lowPrice >= (settings?.freeShippingThreshold ?? 10000) ? 0 : settings?.shippingFee ?? 250;

  const offer =
    variants.length > 1 && lowPrice !== highPrice
      ? {
          "@type": "AggregateOffer",
          url: productUrl,
          priceCurrency: "PKR",
          lowPrice,
          highPrice,
          offerCount: variants.length,
          availability,
          seller: { "@id": `${base}/#organization` },
        }
      : {
          "@type": "Offer",
          url: productUrl,
          priceCurrency: "PKR",
          price: lowPrice,
          availability,
          itemCondition: "https://schema.org/NewCondition",
          seller: { "@id": `${base}/#organization` },
          shippingDetails: {
            "@type": "OfferShippingDetails",
            shippingRate: { "@type": "MonetaryAmount", value: shippingRate, currency: "PKR" },
            shippingDestination: { "@type": "DefinedRegion", addressCountry: "PK" },
          },
        };

  const ld = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${productUrl}#product`,
    name: product.name,
    description: stripDescriptionMarkdown(product.description),
    image: allImages,
    sku: `MC-${product.id}`,
    material: product.material || "Powder-coated mild steel",
    category: product.category?.name || "Metal Decor",
    brand: {
      "@type": "Brand",
      name: settings?.storeName || "Metal Canvas",
    },
    offers: offer,
  };

  if (reviews.length > 0) {
    const avg = reviews.reduce((s, r) => s + r.rating, 0) / reviews.length;
    ld.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Number(avg.toFixed(1)),
      reviewCount: reviews.length,
      bestRating: 5,
      worstRating: 1,
    };
    ld.review = reviews.slice(0, 5).map((r) => ({
      "@type": "Review",
      author: { "@type": "Person", name: r.name },
      reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 },
      reviewBody: r.comment,
      datePublished: r.createdAt ? new Date(r.createdAt).toISOString().slice(0, 10) : undefined,
    }));
  }

  return ld;
}

export function buildBreadcrumbLd(items = [], baseUrl) {
  const base = String(baseUrl || "https://www.metalcanvas.me").replace(/\/$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: it.name,
      item: it.path.startsWith("http") ? it.path : `${base}${it.path}`,
    })),
  };
}

export function buildFaqLd(faqs = []) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: f.a,
      },
    })),
  };
}

export function buildCustomServiceLd({ settings, baseUrl }) {
  const base = String(baseUrl || "https://www.metalcanvas.me").replace(/\/$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${base}/custom-design#service`,
    name: "Custom Metal Fabrication & Bespoke Decor Studio",
    serviceType: "Bespoke Metal Shelves, Art Pieces, Room Partitions & Signage Fabrication",
    provider: { "@id": `${base}/#organization` },
    areaServed: { "@type": "Country", name: "Pakistan" },
    description:
      "Upload a reference photo, sketch, or room dimensions to receive a free digital CAD proof and transparent PKR quote online within 24 hours. Approve and pay online via Credit/Debit Card or Bank Transfer with nationwide foam-crated delivery across Pakistan.",
    hasOfferCatalog: {
      "@type": "OfferCatalog",
      name: "Custom Metalwork Categories",
      itemListElement: CUSTOM_ITEM_TYPES.map((type) => ({
        "@type": "Offer",
        itemOffered: { "@type": "Service", name: type },
      })),
    },
    additionalProperty: CUSTOM_FINISHES.map((finish) => ({
      "@type": "PropertyValue",
      name: "Available Finish",
      value: finish,
    })),
    termsOfService: `${base}/policies/terms`,
  };
}

export function buildCollectionItemListLd({ title, description, products = [], urlPath = "/shop", baseUrl }) {
  const base = String(baseUrl || "https://www.metalcanvas.me").replace(/\/$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: title,
    description,
    url: `${base}${urlPath}`,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: products.length,
      itemListElement: products.slice(0, 24).map((p, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        url: `${base}/product/${encodeURIComponent(p.slug)}`,
        name: p.name,
      })),
    },
  };
}

export function buildHomeWebPageLd({ settings, content = null, baseUrl }) {
  const base = String(baseUrl || "https://www.metalcanvas.me").replace(/\/$/, "");
  const name = settings?.storeName || "Metal Canvas";
  const heroImg = absoluteMediaUrl(content?.hero?.image || "/images/metal_shelf.jpg", base);
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${base}/#webpage`,
    url: `${base}/`,
    name: `${name} — Official Website | Handcrafted Metal Shelves & Custom Decor`,
    description:
      `Official online store of ${name} (${base.replace(/^https?:\/\//i, "")}) — ready-made and custom handcrafted metal shelves, wall decor, furniture & bespoke metalwork delivered nationwide across Pakistan.`,
    inLanguage: "en-PK",
    isPartOf: { "@id": `${base}/#website` },
    about: { "@id": `${base}/#organization` },
    mainEntity: { "@id": `${base}/#organization` },
    primaryImageOfPage: {
      "@type": "ImageObject",
      url: heroImg,
    },
  };
}

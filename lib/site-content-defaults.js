// Client-safe default website content & theme presets for the Admin Page Customizer.

export const THEME_PRESETS = {
  brass: {
    label: "Brushed Brass (Default)",
    bg: "hsl(36 24% 95%)",
    surface: "hsl(36 33% 98%)",
    brass: "hsl(37 44% 50%)",
    brassLight: "hsl(39 52% 66%)",
    brassDark: "hsl(33 46% 36%)",
    steel: "hsl(30 5% 11%)",
  },
  copper: {
    label: "Burnished Copper",
    bg: "hsl(28 24% 95%)",
    surface: "hsl(28 32% 98%)",
    brass: "hsl(20 55% 46%)",
    brassLight: "hsl(24 62% 62%)",
    brassDark: "hsl(18 58% 34%)",
    steel: "hsl(20 8% 12%)",
  },
  emerald: {
    label: "Royal Emerald & Gold",
    bg: "hsl(40 22% 96%)",
    surface: "hsl(40 30% 99%)",
    brass: "hsl(158 46% 32%)",
    brassLight: "hsl(158 44% 48%)",
    brassDark: "hsl(160 52% 22%)",
    steel: "hsl(162 24% 11%)",
  },
  slate: {
    label: "Architectural Slate",
    bg: "hsl(210 16% 95%)",
    surface: "hsl(210 20% 99%)",
    brass: "hsl(214 38% 42%)",
    brassLight: "hsl(214 44% 60%)",
    brassDark: "hsl(216 42% 30%)",
    steel: "hsl(215 18% 13%)",
  },
  obsidian: {
    label: "Minimal Charcoal",
    bg: "hsl(0 0% 96%)",
    surface: "hsl(0 0% 100%)",
    brass: "hsl(0 0% 16%)",
    brassLight: "hsl(0 0% 35%)",
    brassDark: "hsl(0 0% 8%)",
    steel: "hsl(0 0% 9%)",
  },
};

export const FONT_PRESETS = {
  inter: {
    label: "Inter (Clean Sans-Serif — Recommended)",
    category: "Modern Sans-Serif",
    description: "Top e-commerce readability standard — ultra-clean, crisp, and effortless to read on mobile & desktop.",
    display: 'var(--font-inter), system-ui, -apple-system, "Segoe UI", sans-serif',
    body: 'var(--font-inter), system-ui, -apple-system, "Segoe UI", sans-serif',
    headingWeight: "600",
    headingTracking: "-0.025em",
    sampleNames: "Inter",
  },
  "plus-jakarta": {
    label: "Plus Jakarta Sans (Geometric Sans)",
    category: "Geometric Sans-Serif",
    description: "Clean, friendly modern sans-serif with sharp product headings and smooth body readability.",
    display: 'var(--font-plus-jakarta), system-ui, -apple-system, "Segoe UI", sans-serif',
    body: 'var(--font-plus-jakarta), system-ui, -apple-system, "Segoe UI", sans-serif',
    headingWeight: "600",
    headingTracking: "-0.02em",
    sampleNames: "Plus Jakarta Sans",
  },
  "dm-sans": {
    label: "DM Sans (Minimal Clean Sans)",
    category: "Minimalist Sans-Serif",
    description: "Light, airy, distraction-free sans-serif built for high-clarity product catalogs and pricing.",
    display: 'var(--font-dm-sans), system-ui, -apple-system, "Segoe UI", sans-serif',
    body: 'var(--font-dm-sans), system-ui, -apple-system, "Segoe UI", sans-serif',
    headingWeight: "600",
    headingTracking: "-0.02em",
    sampleNames: "DM Sans",
  },
  poppins: {
    label: "Poppins + Inter (Bold Clean Sans)",
    category: "Bold Storefront Sans",
    description: "Confident geometric Poppins headings paired with ultra-readable Inter body & price text.",
    display: 'var(--font-poppins), system-ui, -apple-system, "Segoe UI", sans-serif',
    body: 'var(--font-inter), system-ui, -apple-system, "Segoe UI", sans-serif',
    headingWeight: "600",
    headingTracking: "-0.015em",
    sampleNames: "Poppins / Inter",
  },
  montserrat: {
    label: "Montserrat + Open Sans (Classic Store Sans)",
    category: "Classic Retail Sans",
    description: "Popular furniture & home-decor retail sans-serif pairing with crisp legibility at every size.",
    display: 'var(--font-montserrat), system-ui, -apple-system, "Segoe UI", sans-serif',
    body: 'var(--font-open-sans), system-ui, -apple-system, "Segoe UI", sans-serif',
    headingWeight: "600",
    headingTracking: "-0.02em",
    sampleNames: "Montserrat / Open Sans",
  },
  editorial: {
    label: "Fraunces + Manrope (Classic Serif)",
    category: "Editorial Serif",
    description: "Traditional crafted display serif headings with clean Manrope sans-serif body text.",
    display: 'var(--font-fraunces), "Georgia", serif',
    body: 'var(--font-manrope), system-ui, -apple-system, "Segoe UI", sans-serif',
    headingWeight: "500",
    headingTracking: "-0.02em",
    sampleNames: "Fraunces / Manrope",
  },
};

export const DEFAULT_SITE_CONTENT = {
  brand: {
    logoUrl: "",
    logoHeight: 38,
    logoShape: "none", // none | circle | rounded | pill | square
    logoBg: "transparent", // transparent | dark | light | brass
    logoBorder: "none", // none | subtle | brass | ink
    logoFit: "contain", // contain | cover
    logoPadding: 4, // 0..14 px inside box shapes
    logoShadow: false,
    showNameWithLogo: true,
    logoTagline: "",
  },
  theme: {
    preset: "brass",
    fontPreset: "inter",
  },
  announcement: {
    show: true,
    text: "Ready-made & custom metal shelves, art pieces & decor · Free delivery over Rs 10,000 · Code: WELCOME10",
  },
  hero: {
    show: true,
    eyebrow: "Metal Canvas · Ready-Made & Custom Metal Craft Studio",
    headingBefore: "Shelves, art pieces & decor —",
    headingItalic: "forged",
    headingAfter: "for your space.",
    subtitle:
      "Not just wall frames — we craft decorative floating shelves, tabletop sculptures, planter & console stands, jali room partitions, calligraphy, and 100% custom metal designs made to your exact dimensions.",
    image: "/images/metal_shelf.jpg",
    images: [],
    autoRotate: true,
    intervalSeconds: 5,
    primaryCtaText: "Shop Catalog Items",
    primaryCtaHref: "/shop",
    secondaryCtaText: "Order Custom Design",
    secondaryCtaHref: "/custom-design",
    stats: [
      { value: "12,000+", label: "Pieces crafted" },
      { value: "4.9 / 5", label: "Customer rating" },
      { value: "120+", label: "Cities delivered" },
    ],
  },
  trust: {
    show: true,
    items: [
      { title: "Ready-made & custom", subtitle: "Order catalog or your own design" },
      { title: "Nationwide delivery", subtitle: "Free over Rs 10,000" },
      { title: "Secure Payments", subtitle: "Card, COD & Bank Transfer" },
      { title: "Rust-proof steel", subtitle: "1-year finish warranty" },
    ],
  },
  dualShowcase: {
    show: true,
    eyebrow: "Two main categories",
    heading: "Choose Ready Made — or order Custom",
    readyCard: {
      eyebrow: "Category 01 · Ready Made",
      title: "Ready-Made Collection",
      description:
        "Browse our handcrafted sub-categories — Decorative Shelves, Stands & Tabletop Decor, Art Pieces & Sculptures, Screens & Partitions, Islamic Art, Clocks & Metal Prints — ready to dispatch nationwide.",
      buttonText: "Explore Ready Made",
      buttonHref: "/shop?category=ready-made",
      image: "/images/console_stand.jpg",
    },
    customCard: {
      eyebrow: "Category 02 · Custom",
      title: "Custom Design Studio",
      description:
        "Have a Pinterest photo, hand sketch, or exact room dimensions for a decorative shelf, jali divider, console stand, sculpture, or house sign? Upload your idea and get a free digital proof & PKR quote within 24 hours.",
      buttonText: "Start Custom Design",
      buttonHref: "/custom-design",
      image: "/images/custom_craft.jpg",
    },
  },
  categoriesSection: {
    show: true,
    eyebrow: "Ready Made Sub-Categories",
    heading: "Browse by craft & room",
  },
  bestsellersSection: {
    show: true,
    eyebrow: "Ready-Made Bestsellers",
    heading: "Shelves, sculptures, stands & statement pieces",
  },
  workshopSection: {
    show: true,
    eyebrow: "The workshop",
    heading: "From sketch or photo to forged steel",
    lead: "Whether it's a floating walnut-and-steel shelf, a room divider, a sculptural centerpiece, or custom wall art — every piece is cut, welded, and finished in-house in Lahore.",
    image: "/images/partition_screen.jpg",
    primaryBtnText: "Start a custom design",
    primaryBtnHref: "/custom-design",
    secondaryBtnText: "Read our story",
    secondaryBtnHref: "/about",
    steps: [
      {
        title: "CAD & artisan design",
        description: "We turn your measurements, sketches, or reference photos into clean laser-cut & weldable blueprints.",
      },
      {
        title: "Precision cutting & fabrication",
        description: "Fibre lasers, clean TIG/MIG welds, and solid kiln-dried walnut or oak paired with heavy-gauge steel.",
      },
      {
        title: "Oven-baked finish & safe crating",
        description: "Powder-coated matte black, brushed brass, or antique copper — foam-crated for nationwide delivery.",
      },
    ],
  },
  reviewsSection: {
    show: true,
    eyebrow: "Verified reviews",
    heading: "What our customers say",
  },
  ctaBand: {
    show: true,
    eyebrow: "Custom Design Studio",
    heading: "Need a custom shelf, stand, partition or art piece?",
    description:
      "Upload your reference photo or sketch with dimensions — review your digital proof, approve, and pay online with automatic email updates.",
    buttonText: "Submit custom design",
    buttonHref: "/custom-design",
    showTrackButton: true,
  },
  aboutPage: {
    eyebrow: "Our workshop",
    heading: "More than wall art — full bespoke metalwork in Lahore",
    lead: "We craft decorative steel & wood shelves, tabletop art pieces, minimalist stands, geometric partitions, wall sculptures, clocks, and one-of-a-kind custom fabrications.",
    image: "/images/custom_craft.jpg",
    section1Title: "Real steel, solid timber, real craftsmanship",
    section1Body1:
      "Every shelf, art piece, stand, and partition is fabricated in our Lahore workshop from heavy-gauge mild or galvanised steel paired with kiln-dried walnut and oak where wood meets metal.",
    section1Body2:
      "After precision laser cutting and clean welding, our craftsmen hand-sand every joint, treat the steel with rust-inhibiting primer, and oven-bake powder coats or hand-rub brushed brass and antique copper finishes.",
    section2Title: "Ready-made designs or 100% custom",
    section2Body:
      "You can order directly from our Ready Made collection with 1-click checkout or upload your own photo, sketch, and room dimensions in our Custom Design Studio — we post your digital proof online for 1-click approval and payment before crafting.",
  },
  authPages: {
    loginImage: "/images/calligraphy_gold.jpg",
    loginImageAlt: "Handcrafted metal decor by Metal Canvas",
    loginQuote: "Every piece is cut, sanded and finished by hand in Lahore.",
    loginEyebrow: "Welcome back",
    loginHeading: "Log in",
    registerImage: "/images/tree_of_life.jpg",
    registerImageAlt: "Handcrafted metal wall art by Metal Canvas",
    registerQuote: "Track your orders, save your details and shop faster next time.",
    registerEyebrow: "Step 1 of 2 · New customer",
    registerHeading: "Create an account",
  },
  footer: {
    description:
      "Metal Canvas — handcrafted decorative metal shelves, sculptural art pieces, planter & console stands, partitions, wall decor, and 100% custom metalwork delivered nationwide across Pakistan.",
    copyrightNote: "All prices in Pakistani Rupees (PKR).",
  },
  social: {
    googleBusinessUrl: "",
    facebookUrl: "",
    instagramUrl: "",
    youtubeUrl: "",
    tiktokUrl: "",
    pinterestUrl: "",
  },
};

export function mergeSiteContent(overrides) {
  if (!overrides || typeof overrides !== "object") return structuredClone(DEFAULT_SITE_CONTENT);
  const out = structuredClone(DEFAULT_SITE_CONTENT);
  for (const section of Object.keys(DEFAULT_SITE_CONTENT)) {
    const patch = overrides[section];
    if (!patch || typeof patch !== "object") continue;
    for (const key of Object.keys(DEFAULT_SITE_CONTENT[section])) {
      if (patch[key] === undefined) continue;
      if (
        typeof DEFAULT_SITE_CONTENT[section][key] === "object" &&
        DEFAULT_SITE_CONTENT[section][key] !== null &&
        !Array.isArray(DEFAULT_SITE_CONTENT[section][key])
      ) {
        out[section][key] = { ...DEFAULT_SITE_CONTENT[section][key], ...(patch[key] || {}) };
      } else {
        out[section][key] = patch[key];
      }
    }
  }
  const rawHeroHref = String(out.hero?.primaryCtaHref || "").trim();
  if (
    !rawHeroHref ||
    rawHeroHref === "/shop?category=ready-made" ||
    rawHeroHref === "/shop?availability=ready-made"
  ) {
    out.hero.primaryCtaHref = "/shop";
  }
  return out;
}

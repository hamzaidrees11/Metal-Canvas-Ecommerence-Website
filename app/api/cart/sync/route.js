import { prisma } from "@/lib/prisma";
import { ok, readJson } from "@/lib/api";
import { buildProductColorOptions, evaluateCartCodEligibility, parseProductImages, parseProductVariants } from "@/lib/store";
import { getStoreSettings } from "@/lib/settings";

// POST /api/cart/sync -> syncs localStorage cart items with live DB prices, stock, variants & colour/photo options
export async function POST(request) {
  const body = await readJson(request);
  const items = Array.isArray(body.items) ? body.items : [];
  const settings = await getStoreSettings();

  if (items.length === 0) {
    return ok({
      items: [],
      productOptions: {},
      changed: false,
      removed: [],
      codAllowed: true,
      advanceOnlyItems: [],
      shippingConfig: {
        freeShippingThreshold: settings.freeShippingThreshold,
        shippingFee: settings.shippingFee,
      },
    });
  }

  const ids = [...new Set(items.map((i) => parseInt(i.id ?? i.productId, 10)).filter(Number.isFinite))];
  const products = await prisma.product.findMany({ where: { id: { in: ids }, active: true } });
  const byId = new Map(products.map((p) => [p.id, p]));
  const productOptions = {};
  for (const p of products) {
    productOptions[p.id] = buildProductColorOptions(p);
  }

  let changed = false;
  const removed = [];
  const synced = [];

  for (const item of items) {
    const id = parseInt(item.id ?? item.productId, 10);
    const p = byId.get(id);
    if (!p) {
      changed = true;
      removed.push(item.name || `Item #${id}`);
      continue;
    }

    const gallery = parseProductImages(p);
    const variants = parseProductVariants(p.variants);
    let price = p.price;
    let stock = p.stock;
    let variantLabel = item.variantLabel || null;
    let resolvedImage = p.image;

    if (variants.length > 0) {
      let vIdx = variantLabel ? variants.findIndex((x) => x.label === variantLabel) : -1;
      if (vIdx < 0 && !variantLabel) {
        vIdx = variants.findIndex((x) => x.stock > 0);
        if (vIdx < 0) vIdx = 0;
        variantLabel = variants[vIdx]?.label || null;
        changed = true;
      }
      if (vIdx < 0) {
        changed = true;
        removed.push(`${p.name} (${variantLabel})`);
        continue;
      }
      const v = variants[vIdx];
      price = v.price;
      stock = v.stock;
      resolvedImage = v.image || gallery[vIdx] || p.image;
    } else if (gallery.length > 1) {
      // Preserve customer's selected colour/style photo if it belongs to this product's verified gallery
      const matchedIdx = item.image ? gallery.indexOf(item.image) : -1;
      if (matchedIdx >= 0) {
        resolvedImage = gallery[matchedIdx];
        if (!variantLabel) {
          variantLabel = matchedIdx === 0 ? "Option 1 (Main)" : `Option ${matchedIdx + 1}`;
          changed = true;
        }
      } else {
        resolvedImage = gallery[0] || p.image;
        if (!variantLabel) {
          variantLabel = "Option 1 (Main)";
          changed = true;
        }
      }
    }

    if (stock <= 0) {
      changed = true;
      removed.push(`${p.name}${variantLabel ? ` (${variantLabel})` : ""} (sold out)`);
      continue;
    }

    const quantity = Math.min(Math.max(1, parseInt(item.quantity, 10) || 1), stock, 20);
    const allowCod = Boolean(p.allowCod);
    if (
      price !== item.price ||
      stock !== item.stock ||
      quantity !== item.quantity ||
      p.name !== item.name ||
      resolvedImage !== item.image ||
      allowCod !== Boolean(item.allowCod)
    ) {
      changed = true;
    }

    synced.push({
      key: `${p.id}|${variantLabel || ""}|${item.customText || ""}|${item.customImage || ""}`,
      id: p.id,
      slug: p.slug,
      name: p.name,
      price,
      image: resolvedImage,
      stock,
      allowCod,
      quantity,
      variantLabel,
      customText: item.customText || "",
      customImage: item.customImage || "",
    });
  }

  const { codAllowed, advanceOnlyItems } = evaluateCartCodEligibility(synced);

  return ok({
    items: synced,
    productOptions,
    changed,
    removed,
    codAllowed,
    advanceOnlyItems,
    shippingConfig: {
      freeShippingThreshold: settings.freeShippingThreshold,
      shippingFee: settings.shippingFee,
    },
  });
}

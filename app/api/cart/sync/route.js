import { prisma } from "@/lib/prisma";
import { ok, readJson } from "@/lib/api";
import { parseProductVariants } from "@/lib/store";
import { getStoreSettings } from "@/lib/settings";

// POST /api/cart/sync -> syncs localStorage cart items with live DB prices, stock & variants
export async function POST(request) {
  const body = await readJson(request);
  const items = Array.isArray(body.items) ? body.items : [];
  const settings = await getStoreSettings();

  if (items.length === 0) {
    return ok({
      items: [],
      changed: false,
      removed: [],
      shippingConfig: {
        freeShippingThreshold: settings.freeShippingThreshold,
        shippingFee: settings.shippingFee,
      },
    });
  }

  const ids = [...new Set(items.map((i) => parseInt(i.id ?? i.productId, 10)).filter(Number.isFinite))];
  const products = await prisma.product.findMany({ where: { id: { in: ids }, active: true } });
  const byId = new Map(products.map((p) => [p.id, p]));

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

    const variants = parseProductVariants(p.variants);
    let price = p.price;
    let stock = p.stock;
    let variantLabel = item.variantLabel || null;

    if (variants.length > 0) {
      let v = variantLabel ? variants.find((x) => x.label === variantLabel) : null;
      if (!v && !variantLabel) {
        v = variants.find((x) => x.stock > 0) || variants[0];
        variantLabel = v?.label || null;
        changed = true;
      }
      if (!v) {
        changed = true;
        removed.push(`${p.name} (${variantLabel})`);
        continue;
      }
      price = v.price;
      stock = v.stock;
    }

    if (stock <= 0) {
      changed = true;
      removed.push(`${p.name}${variantLabel ? ` (${variantLabel})` : ""} (sold out)`);
      continue;
    }

    const quantity = Math.min(Math.max(1, parseInt(item.quantity, 10) || 1), stock, 20);
    if (price !== item.price || stock !== item.stock || quantity !== item.quantity || p.name !== item.name || p.image !== item.image) {
      changed = true;
    }

    synced.push({
      key: item.key || `${p.id}|${variantLabel || ""}|${item.customText || ""}|${item.customImage || ""}`,
      id: p.id,
      slug: p.slug,
      name: p.name,
      price,
      image: p.image,
      stock,
      quantity,
      variantLabel,
      customText: item.customText || "",
      customImage: item.customImage || "",
    });
  }

  return ok({
    items: synced,
    changed,
    removed,
    shippingConfig: {
      freeShippingThreshold: settings.freeShippingThreshold,
      shippingFee: settings.shippingFee,
    },
  });
}

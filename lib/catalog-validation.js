// Pure, test-safe product input validation shared by server routes and unit tests.
import { isSafeMediaUrl, parseProductVariants } from "./store.js";

/** Validates and normalises admin product input. Returns { data } or { error }. */
export function parseProductInput(body) {
  const name = String(body?.name || "").trim();
  const description = String(body?.description || "").trim();
  const image = String(body?.image || "").trim();
  const price = parseInt(body?.price, 10);
  const comparePrice = body?.comparePrice ? parseInt(body.comparePrice, 10) : null;
  const stock = parseInt(body?.stock, 10);
  const categoryId = parseInt(body?.categoryId, 10);

  if (!name || !description || !image) return { error: "Name, description and image are required." };
  if (!isSafeMediaUrl(image)) return { error: "Image must be a valid relative path (/images/...) or http(s) URL." };
  if (!Number.isFinite(price) || price <= 0) return { error: "Price must be a positive amount in rupees." };
  if (comparePrice !== null && (!Number.isFinite(comparePrice) || comparePrice <= price))
    return { error: "Compare-at price must be higher than the price." };
  if (!Number.isFinite(stock) || stock < 0) return { error: "Stock must be 0 or more." };
  if (!Number.isFinite(categoryId) || categoryId <= 0) return { error: "Please choose a category." };

  const rawImages = Array.isArray(body.images)
    ? body.images
    : typeof body.images === "string"
      ? body.images.split(/\r?\n|,/)
      : [];
  const images = [...new Set(rawImages.map((u) => String(u || "").trim()).filter((u) => isSafeMediaUrl(u)))];

  const variants = parseProductVariants(body.variants);
  const customizable = Boolean(body.customizable);
  const customPrompt = String(body.customPrompt || "").trim() || null;

  return {
    data: {
      name,
      description,
      image,
      images: JSON.stringify(images),
      price,
      comparePrice,
      stock,
      variants: JSON.stringify(variants),
      customizable,
      customPrompt,
      allowCod: Boolean(body.allowCod),
      categoryId,
      material: String(body.material || "").trim() || "Mild steel, powder coated",
      size: String(body.size || "").trim() || "24 x 24 in",
      featured: Boolean(body.featured),
      active: body.active === undefined ? true : Boolean(body.active),
    },
  };
}

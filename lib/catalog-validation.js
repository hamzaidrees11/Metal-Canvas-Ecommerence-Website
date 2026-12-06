// Pure, test-safe product input validation shared by server routes and unit tests.
import { isSafeMediaUrl, parseProductVariants } from "./store.js";
import { SIZE_BUCKET_OPTIONS, parseStringList } from "./catalog-taxonomy.js";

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

  const rawAvail = String(body.availability || "").trim().toLowerCase();
  const availability = rawAvail === "made-to-order" ? "made-to-order" : "ready-made";
  const materials = parseStringList(body.materials).slice(0, 10);
  const colors = parseStringList(body.colors).slice(0, 12);
  const placement = parseStringList(body.placement).slice(0, 8);
  const rooms = parseStringList(body.rooms).slice(0, 10);
  const rawSizeBucket = String(body.sizeBucket || "").trim();
  const sizeBucket = SIZE_BUCKET_OPTIONS.includes(rawSizeBucket) ? rawSizeBucket : "Medium";
  const searchKeywords = parseStringList(body.searchKeywords)
    .map((kw) => kw.slice(0, 80))
    .slice(0, 40);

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
      availability,
      materials: JSON.stringify(materials),
      colors: JSON.stringify(colors),
      placement: JSON.stringify(placement),
      rooms: JSON.stringify(rooms),
      sizeBucket,
      searchKeywords: JSON.stringify(searchKeywords),
      categoryId,
      material: String(body.material || "").trim() || "Mild steel, powder coated",
      size: String(body.size || "").trim() || "24 x 24 in",
      featured: Boolean(body.featured),
      active: body.active === undefined ? true : Boolean(body.active),
    },
  };
}

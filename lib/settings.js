import "server-only";
import { prisma } from "./prisma";
import { DEFAULT_STORE } from "./store";

const ALLOWED_KEYS = [
  "storeName",
  "tagline",
  "phone",
  "whatsapp",
  "email",
  "city",
  "freeShippingThreshold",
  "shippingFee",
  "jazzcashNote",
  "easypaisaNote",
  "bankNote",
];

/** Loads editable store settings from DB with safe defaults. */
export async function getStoreSettings() {
  try {
    const rows = await prisma.storeSetting.findMany();
    const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    const threshold = parseInt(map.freeShippingThreshold, 10);
    const fee = parseInt(map.shippingFee, 10);
    return {
      storeName: map.storeName || DEFAULT_STORE.storeName,
      tagline: map.tagline || DEFAULT_STORE.tagline,
      phone: map.phone || DEFAULT_STORE.phone,
      whatsapp: (map.whatsapp || DEFAULT_STORE.whatsapp).replace(/[^\d]/g, ""),
      email: map.email || DEFAULT_STORE.email,
      city: map.city || DEFAULT_STORE.city,
      freeShippingThreshold: Number.isFinite(threshold) && threshold >= 0 ? threshold : DEFAULT_STORE.freeShippingThreshold,
      shippingFee: Number.isFinite(fee) && fee >= 0 ? fee : DEFAULT_STORE.shippingFee,
      jazzcashNote: map.jazzcashNote || DEFAULT_STORE.jazzcashNote,
      easypaisaNote: map.easypaisaNote || DEFAULT_STORE.easypaisaNote,
      bankNote: map.bankNote || DEFAULT_STORE.bankNote,
    };
  } catch {
    return { ...DEFAULT_STORE };
  }
}

export async function saveStoreSettings(input) {
  const entries = [];
  for (const key of ALLOWED_KEYS) {
    if (input[key] !== undefined) {
      let val = String(input[key]).trim();
      if (key === "whatsapp") val = val.replace(/[^\d]/g, "");
      if (key === "freeShippingThreshold" || key === "shippingFee") {
        const num = parseInt(val, 10);
        if (!Number.isFinite(num) || num < 0) continue;
        val = String(num);
      }
      entries.push([key, val]);
    }
  }
  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.storeSetting.upsert({
        where: { key },
        update: { value },
        create: { key, value },
      })
    )
  );
  return getStoreSettings();
}

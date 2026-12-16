import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import {
  PROVINCES,
  isSafeMediaUrl,
  validateCustomTransition,
} from "@/lib/store";
import {
  validateEmail,
  validateFullName,
  validatePakPhone,
} from "@/lib/auth-validation";
import { validateCityInProvince } from "@/lib/pakistan-locations";
import {
  calculateCustomReceiptTotals,
  composeAdminNotesWithReceipt,
  sanitizeCustomReceipt,
  sanitizeOrderSource,
  validateExternalOrderNo,
} from "@/lib/custom-receipt";
import { getStoreSettings } from "@/lib/settings";
import { sendCustomQuoteEmail } from "@/lib/email";

const SOURCE_PREFIX = {
  WEBSITE: "CR",
  FACEBOOK: "FB",
  INSTAGRAM: "IG",
  PHONE: "PH",
  WALK_IN: "WK",
  OTHER: "EXT",
};

function makeRequestNo(orderSource = "FACEBOOK") {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const rand = crypto.randomBytes(2).toString("hex").toUpperCase();
  const prefix = SOURCE_PREFIX[orderSource] || "CR";
  return `${prefix}-${ymd}-${rand}`;
}

const INITIAL_STAGE_PRESETS = {
  QUOTED_UNPAID: { status: "QUOTED", paymentStatus: "UNPAID" },
  ADVANCE_PAID: { status: "IN_PRODUCTION", paymentStatus: "ADVANCE_PAID" },
  READY_FOR_BALANCE: { status: "READY_FOR_BALANCE", paymentStatus: "ADVANCE_PAID" },
  PAID_COMPLETED: { status: "COMPLETED", paymentStatus: "PAID" },
};

// POST /api/admin/custom-orders
// Allows Admin to create & save an external order (Facebook, Instagram, Phone, Walk-in, etc.)
// directly with a full customizable Official Metal Canvas Receipt so all off-site orders are tracked in one system.
export async function POST(request) {
  const admin = await requireAdmin();
  if (!admin) return fail("Admin access required.", 403);

  const [body, settings] = await Promise.all([readJson(request), getStoreSettings()]);

  const orderSource = sanitizeOrderSource(body.orderSource, "FACEBOOK");
  const rawName = String(body.name || "").trim();
  const rawPhone = String(body.phone || "").trim();
  const rawEmail = String(body.email || "").trim().toLowerCase();
  const province = String(body.province || "").trim();
  const rawCity = String(body.city || "").trim();
  const deliveryAddress = String(body.deliveryAddress || "").trim().slice(0, 240);
  const itemType = String(body.title || body.itemType || "").trim();
  const rawDescription = String(body.description || "").trim();
  const quantity = Math.min(500, Math.max(1, parseInt(body.quantity, 10) || 1));
  const plainNotes = String(body.adminNotes || "").trim().slice(0, 1000);

  const nameCheck = validateFullName(rawName);
  if (!nameCheck.ok) return fail(nameCheck.error, 400);

  const phoneCheck = validatePakPhone(rawPhone, { required: true });
  if (!phoneCheck.ok) return fail(phoneCheck.error, 400);

  let cleanEmail = "";
  if (rawEmail) {
    const emailCheck = validateEmail(rawEmail);
    if (!emailCheck.ok) return fail(emailCheck.error, 400);
    cleanEmail = emailCheck.value.slice(0, 160);
  }

  let cityLabel = rawCity;
  if (province) {
    if (!PROVINCES.includes(province)) {
      return fail("Please select a valid province in Pakistan.", 400);
    }
    const locCheck = validateCityInProvince(rawCity, province);
    if (!locCheck.ok) return fail(locCheck.error, 400);
    cityLabel = `${locCheck.city}, ${province}`;
  } else if (rawCity.length < 2) {
    return fail("Please select the customer's province and city.", 400);
  }

  if (itemType.length < 3) {
    return fail("Please enter the product or custom item title (at least 3 characters).", 400);
  }

  const orderNoCheck = validateExternalOrderNo(body.orderNo ?? body.requestNo ?? "");
  if (!orderNoCheck.ok) {
    return fail(orderNoCheck.error, 400);
  }

  let requestNo = orderNoCheck.value;
  if (requestNo) {
    const [existingCr, existingOrd] = await Promise.all([
      prisma.customRequest.findUnique({ where: { requestNo }, select: { id: true } }),
      prisma.order.findUnique({ where: { orderNo: requestNo }, select: { id: true } }),
    ]);
    if (existingCr || existingOrd) {
      return fail(
        `Order Number "${requestNo}" already exists. Please use a different Order Number or leave blank to auto-generate.`,
        409
      );
    }
  } else {
    requestNo = makeRequestNo(orderSource);
  }

  const rawReceipt = body.receipt && typeof body.receipt === "object" ? body.receipt : null;
  if (!rawReceipt) {
    return fail("Please add at least one item or expense in the Official Receipt Editor.", 400);
  }

  const cleanedReceipt = sanitizeCustomReceipt(
    {
      ...rawReceipt,
      orderSource,
      deliveryAddress,
      shippingCity: rawReceipt.shippingCity || cityLabel,
    },
    {
      requestNo,
      fallbackCity: cityLabel,
      dropEmptyRows: true,
    }
  );
  if (!cleanedReceipt) {
    return fail("Invalid receipt breakdown data.", 400);
  }

  const totals = calculateCustomReceiptTotals(cleanedReceipt);
  if (totals.grandTotal <= 0) {
    return fail("Please add at least one item price or shipping cost so the receipt total is greater than Rs 0.", 400);
  }

  const presetKey = String(body.initialPaymentState || "QUOTED_UNPAID").trim().toUpperCase();
  const preset = INITIAL_STAGE_PRESETS[presetKey] || INITIAL_STAGE_PRESETS.QUOTED_UNPAID;
  const gateError = validateCustomTransition({
    nextStatus: preset.status,
    nextPaymentStatus: preset.paymentStatus,
  });
  if (gateError) return fail(gateError, 400);

  const rawImgs = Array.isArray(body.referenceImgs) ? body.referenceImgs : [];
  const referenceImgs = rawImgs
    .filter((u) => typeof u === "string" && isSafeMediaUrl(u))
    .map((u) => u.trim().slice(0, 500))
    .slice(0, 3);

  const now = new Date();
  const isAdvancePaid = preset.paymentStatus === "ADVANCE_PAID";
  const isFullyPaid = preset.paymentStatus === "PAID";

  const created = await prisma.customRequest.create({
    data: {
      requestNo,
      userId: null,
      name: nameCheck.value.slice(0, 120),
      email: cleanEmail,
      phone: phoneCheck.value.slice(0, 30),
      city: cityLabel.slice(0, 80),
      itemType: itemType.slice(0, 120),
      quantity,
      description: (rawDescription || itemType).slice(0, 3000),
      referenceImgs: JSON.stringify(referenceImgs),
      status: preset.status,
      paymentStatus: preset.paymentStatus,
      quotedPrice: totals.grandTotal,
      advanceAmount: totals.advanceAmount,
      balanceAmount: totals.balanceAmount,
      adminNotes: composeAdminNotesWithReceipt(plainNotes, cleanedReceipt),
      ...(isAdvancePaid || isFullyPaid
        ? {
            paymentMethod: "BANK",
            advancePaymentMethod: "BANK",
            advancePaidAt: now,
            approvedAt: now,
            paidAmount: isFullyPaid ? totals.grandTotal : totals.advanceAmount,
          }
        : {}),
      ...(isFullyPaid
        ? {
            balancePaymentMethod: "BANK",
            balancePaidAt: now,
            paidAt: now,
          }
        : {}),
    },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });

  if (cleanEmail && body.sendEmail !== false) {
    sendCustomQuoteEmail(created, settings).catch(() => null);
  }

  return ok(
    {
      request: {
        ...created,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
        paidAt: created.paidAt ? created.paidAt.toISOString() : null,
        advancePaidAt: created.advancePaidAt ? created.advancePaidAt.toISOString() : null,
        balancePaidAt: created.balancePaidAt ? created.balancePaidAt.toISOString() : null,
        approvedAt: created.approvedAt ? created.approvedAt.toISOString() : null,
        messages: created.messages.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
      },
      pdfUrl: `/api/custom-requests/${created.id}/pdf`,
      printUrl: `/admin/custom-orders/${created.id}/receipt`,
    },
    201
  );
}

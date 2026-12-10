import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, fail, readJson } from "@/lib/api";
import { PROVINCES, isValidPakPhone } from "@/lib/store";
import { validateFullName, validatePassword, validateStreetAddress } from "@/lib/auth-validation";
import { validateCityInProvince } from "@/lib/pakistan-locations";

export async function PATCH(request) {
  const current = await getCurrentUser();
  if (!current) return fail("Please log in.", 401);

  const body = await readJson(request);
  const data = {};

  if (body.name !== undefined) {
    const nameCheck = validateFullName(body.name);
    if (!nameCheck.ok) return fail(nameCheck.error);
    data.name = nameCheck.value;
  }
  if (body.phone !== undefined) {
    const phone = String(body.phone || "").trim();
    if (phone && !isValidPakPhone(phone)) return fail("Enter a valid Pakistani mobile number, e.g. 03001234567.");
    data.phone = phone || null;
  }
  if (body.address !== undefined) {
    const rawAddress = String(body.address || "").trim();
    if (rawAddress) {
      const addrCheck = validateStreetAddress(rawAddress, {
        name: data.name || current.name,
        email: current.email,
        phone: data.phone !== undefined ? data.phone : current.phone || "",
        accountName: current.name,
        accountEmail: current.email,
        accountPhone: current.phone || "",
        city: body.city !== undefined ? String(body.city || "").trim() : current.city || "",
        province: body.province !== undefined ? String(body.province || "").trim() : current.province || "",
      });
      if (!addrCheck.ok) return fail(addrCheck.error, 400);
      data.address = addrCheck.value;
    } else {
      data.address = null;
    }
  }
  if (body.city !== undefined) data.city = String(body.city || "").trim() || null;
  if (body.postalCode !== undefined) data.postalCode = String(body.postalCode || "").trim() || null;
  if (body.province !== undefined) {
    const province = String(body.province || "").trim();
    if (province && !PROVINCES.includes(province)) return fail("Please choose a valid province.");
    data.province = province || null;
  }

  const nextCity = data.city !== undefined ? data.city : current.city;
  const nextProvince = data.province !== undefined ? data.province : current.province;
  if (nextCity && nextProvince) {
    const locCheck = validateCityInProvince(nextCity, nextProvince);
    if (!locCheck.ok) return fail(locCheck.error, 400);
    data.city = locCheck.city;
  }

  if (body.newPassword) {
    const pwCheck = validatePassword(body.newPassword, {
      name: data.name || current.name,
      email: current.email,
      phone: data.phone !== undefined ? data.phone : current.phone || "",
    });
    if (!pwCheck.ok) return fail(pwCheck.error);
    const fullUser = await prisma.user.findUnique({ where: { id: current.id } });
    if (!body.currentPassword || !(await bcrypt.compare(String(body.currentPassword), fullUser.password))) {
      return fail("Current password is incorrect.", 400);
    }
    data.password = await bcrypt.hash(String(body.newPassword), 10);
  }

  const user = await prisma.user.update({
    where: { id: current.id },
    data,
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      address: true,
      city: true,
      province: true,
      postalCode: true,
    },
  });

  return ok({ user });
}

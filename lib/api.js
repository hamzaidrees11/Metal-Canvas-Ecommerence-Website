import { NextResponse } from "next/server";

/** Small helpers shared by API route handlers. */
export const ok = (data, status = 200) => NextResponse.json(data, { status });
export const fail = (error, status = 400) => NextResponse.json({ error }, { status });

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

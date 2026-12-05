import { NextResponse } from "next/server";
import { readMagicMailLocation } from "@/server/auth/magic-mail";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const location = await readMagicMailLocation(id);
  const headers = { "Cache-Control": "no-store" };
  if (!location) {
    return NextResponse.redirect(new URL("/sign-in", request.url), { headers });
  }
  return NextResponse.redirect(new URL(location, request.url), { headers });
}

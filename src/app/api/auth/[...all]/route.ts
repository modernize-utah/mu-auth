import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";

function unavailable() {
  return Response.json({ error: "database is not configured" }, { status: 503 });
}

export function GET(request: Request) {
  const current = getAuth();
  if (!current) {
    return unavailable();
  }
  return toNextJsHandler(current).GET(request);
}

export function POST(request: Request) {
  const current = getAuth();
  if (!current) {
    return unavailable();
  }
  return toNextJsHandler(current).POST(request);
}

import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";

function unavailable() {
  return Response.json({ error: "database is not configured" }, { status: 503 });
}

function rewriteToCallback(request: Request) {
  const url = new URL(request.url);
  url.pathname = "/api/auth/callback/prisma";
  return new Request(url, request);
}

/** Prisma redirects to /api/auth/callbacks/prisma. Better Auth finishes sign-in at /api/auth/callback/prisma. */
function forward(request: Request) {
  const current = getAuth();
  if (!current) {
    return unavailable();
  }
  return toNextJsHandler(current).GET(rewriteToCallback(request));
}

export function GET(request: Request) {
  return forward(request);
}

export function POST(request: Request) {
  return forward(request);
}

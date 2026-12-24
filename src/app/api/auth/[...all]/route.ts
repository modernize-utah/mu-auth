import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/server/auth/auth";

function unavailable() {
  return Response.json({ error: "database is not configured" }, { status: 503 });
}

function usernameSignInDisabled(request: Request) {
  if (new URL(request.url).pathname === "/api/auth/sign-in/username") {
    return Response.json(
      { message: "Username sign-in is not available", code: "USERNAME_SIGN_IN_DISABLED" },
      { status: 404 },
    );
  }
  return null;
}

async function usernameSignUpDisabled(request: Request) {
  if (new URL(request.url).pathname !== "/api/auth/sign-up/email") {
    return null;
  }
  const body = (await request.clone().json().catch(() => null)) as { username?: unknown } | null;
  if (body && typeof body === "object" && body.username) {
    return Response.json(
      { message: "Sign-up does not accept a username", code: "USERNAME_SIGN_UP_DISABLED" },
      { status: 400 },
    );
  }
  return null;
}

export function GET(request: Request) {
  const disabled = usernameSignInDisabled(request);
  if (disabled) {
    return disabled;
  }
  const current = getAuth();
  if (!current) {
    return unavailable();
  }
  return toNextJsHandler(current).GET(request);
}

export async function POST(request: Request) {
  const disabled = usernameSignInDisabled(request) ?? (await usernameSignUpDisabled(request));
  if (disabled) {
    return disabled;
  }
  const current = getAuth();
  if (!current) {
    return unavailable();
  }
  return toNextJsHandler(current).POST(request);
}

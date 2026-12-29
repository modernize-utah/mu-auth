export const SESSION_NOT_SAVED = "session";

const AUTH_COOKIE_BASES = [
  "better-auth.session_token",
  "better-auth.session_data",
  "better-auth.dont_remember",
  "better-auth.state",
];

function embeddableOrigin(baseURL: string | undefined) {
  if (!baseURL) {
    return false;
  }
  try {
    const url = new URL(baseURL);
    return url.protocol === "https:" || url.hostname === "localhost" || url.hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

export function authCookieAttributes(baseURL: string | undefined) {
  if (!embeddableOrigin(baseURL)) {
    return { sameSite: "lax" as const };
  }
  return { sameSite: "none" as const, secure: true };
}

function authCookieNames() {
  return AUTH_COOKIE_BASES.flatMap((name) => [name, `__Secure-${name}`]);
}

function expiredCookie(name: string, baseURL: string | undefined, partitioned: boolean) {
  const attributes = authCookieAttributes(baseURL);
  const parts = [`${name}=`, "Max-Age=0", "Path=/", "HttpOnly"];
  if ("secure" in attributes && attributes.secure) {
    parts.push("Secure");
  }
  parts.push(`SameSite=${attributes.sameSite === "none" ? "None" : "Lax"}`);
  if (partitioned) {
    parts.push("Partitioned");
  }
  return parts.join("; ");
}

/** Clears both the ordinary session cookie and the iframe copy. */
export function expiredAuthCookies(baseURL: string | undefined) {
  const partitioned = embeddableOrigin(baseURL);
  return authCookieNames().flatMap((name) => {
    const cookies = [expiredCookie(name, baseURL, false)];
    if (partitioned) {
      cookies.push(expiredCookie(name, baseURL, true));
    }
    return cookies;
  });
}

export function appendExpiredAuthCookies(headers: Headers, baseURL: string | undefined) {
  for (const cookie of expiredAuthCookies(baseURL)) {
    headers.append("set-cookie", cookie);
  }
}

/**
 * Keeps a normal first-party cookie for a top-level sign-in and adds the
 * partitioned copy an embedded frame needs.
 */
export function withPartitionedAuthCookies(response: Response, baseURL: string | undefined) {
  if (!embeddableOrigin(baseURL)) {
    return response;
  }
  const cookies = response.headers.getSetCookie();
  if (cookies.length === 0) {
    return response;
  }
  const headers = new Headers();
  response.headers.forEach((value, key) => {
    if (key.toLowerCase() !== "set-cookie") {
      headers.append(key, value);
    }
  });
  for (const cookie of cookies) {
    headers.append("set-cookie", cookie);
    if (!/;\s*Partitioned(?:;|$)/i.test(cookie)) {
      headers.append("set-cookie", `${cookie}; Partitioned`);
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export function signInErrorMessage(code: string | null | undefined) {
  if (code === SESSION_NOT_SAVED) {
    return "Sign-in could not be saved in this browser. Allow cookies for this site, then try again.";
  }
  return null;
}

export function missingSessionSignInUrl(requestUrl: string, returnTo: string | null) {
  const signIn = new URL("/sign-in", requestUrl);
  if (returnTo) {
    signIn.searchParams.set("return_to", returnTo);
    const clientId = new URL(returnTo, requestUrl).searchParams.get("client_id");
    if (clientId) {
      signIn.searchParams.set("client_id", clientId);
    }
  }
  signIn.searchParams.set("error", SESSION_NOT_SAVED);
  return signIn;
}

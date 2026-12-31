/** Maps authorize request fields to their OAuth query parameter names. */
export const AUTHORIZE_PARAMS = {
  responseType: "response_type",
  clientId: "client_id",
  redirectUri: "redirect_uri",
  codeChallenge: "code_challenge",
  codeChallengeMethod: "code_challenge_method",
  state: "state",
  scope: "scope",
  nonce: "nonce",
  prompt: "prompt",
  maxAge: "max_age",
  loginHint: "login_hint",
  acrValues: "acr_values",
  platform: "platform",
} as const;

export type AuthorizeField = keyof typeof AUTHORIZE_PARAMS;
export type AuthorizeFields = Record<AuthorizeField, string>;

const ALWAYS_SENT = new Set<AuthorizeField>([
  "responseType",
  "clientId",
  "redirectUri",
  "codeChallenge",
  "codeChallengeMethod",
  "state",
  "scope",
]);

const ENTRIES = Object.entries(AUTHORIZE_PARAMS) as Array<[AuthorizeField, string]>;

export function readAuthorizeFields(read: (name: string) => string | null | undefined): AuthorizeFields {
  return Object.fromEntries(ENTRIES.map(([field, name]) => [field, read(name) ?? ""])) as AuthorizeFields;
}

export function authorizeParams(fields: AuthorizeFields): Array<[string, string]> {
  return ENTRIES.filter(([field]) => ALWAYS_SENT.has(field) || fields[field]).map(([field, name]) => [name, fields[field]]);
}

export function authorizePath(fields: AuthorizeFields): string {
  return `/oauth/authorize?${new URLSearchParams(authorizeParams(fields)).toString()}`;
}

/** Reads the authorize request carried inside a return path. */
export function authorizeFieldsFromPath(path: string | null | undefined): AuthorizeFields | null {
  if (!path?.startsWith("/oauth/authorize?")) {
    return null;
  }
  const params = new URLSearchParams(path.slice(path.indexOf("?") + 1));
  return readAuthorizeFields((name) => params.get(name));
}

/** Lists what an application receives. Web clients always receive the full profile. */
export function sharedClaims(scope: string, mobile: boolean): string[] {
  const granted = new Set(scope.split(" "));
  return [
    ...(!mobile || granted.has("profile") ? ["Your name"] : []),
    ...(!mobile || granted.has("email") ? ["Your email address"] : []),
    "Your account ID and how and when you signed in",
    "Whether this is a child account",
    ...(mobile && granted.has("account") ? ["Permission to manage your password, PIN, and child accounts"] : []),
  ];
}

/** Finds the authorize request in a return path, including one nested inside an account page. */
export function nestedAuthorizeFields(path: string | null | undefined): AuthorizeFields | null {
  const direct = authorizeFieldsFromPath(path);
  if (direct || !path?.includes("?")) {
    return direct;
  }
  return authorizeFieldsFromPath(new URLSearchParams(path.slice(path.indexOf("?") + 1)).get("return_to"));
}

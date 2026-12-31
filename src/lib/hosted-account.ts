import { safeInternalPath } from "@/lib/return-to";

export const HOSTED_SECTIONS = [
  { id: "overview", path: "/account", label: "Apps" },
  { id: "security", path: "/account/security", label: "Security" },
  { id: "providers", path: "/account/providers", label: "Providers" },
  { id: "delete", path: "/account/delete", label: "Delete" },
] as const;

export type HostedSection = (typeof HOSTED_SECTIONS)[number]["id"];

export type HostedContext = { clientId: string | null; redirectUri: string | null; state: string | null; returnTo: string | null };

export function hostedSection(slug: string[] | undefined) {
  const path = ["/account", ...(slug ?? [])].join("/");
  return HOSTED_SECTIONS.find((item) => item.path === path) ?? null;
}

export function readHostedContext(search: Record<string, string | string[] | undefined>): HostedContext {
  const read = (name: string) => (typeof search[name] === "string" && search[name] ? (search[name] as string) : null);
  const returnTo = safeInternalPath(read("return_to"));
  return {
    clientId: read("client_id"),
    redirectUri: read("redirect_uri"),
    state: read("state"),
    returnTo: returnTo?.startsWith("/oauth/authorize") ? returnTo : null,
  };
}

export function hostedPath(path: string, context: HostedContext, extra: Record<string, string> = {}) {
  const params = new URLSearchParams(extra);
  const entries = { client_id: context.clientId, redirect_uri: context.redirectUri, state: context.state, return_to: context.returnTo };
  for (const [key, value] of Object.entries(entries)) {
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

/** Adds the outcome to a callback that was already checked against the client's registered list. */
export function withAccountEvent(callback: string | null, event: "account_deleted" | "account_disconnected") {
  if (!callback) return null;
  const url = new URL(callback);
  url.searchParams.set("account_event", event);
  return url.href;
}

import type { ListTabIcon } from "@/components/layout/list-tabs";

export const documentationSections = [
  { id: "sign-in", title: "Sign in", icon: "log-in" },
  { id: "register", title: "Register an application", icon: "app-window" },
  { id: "authorize", title: "Send someone to sign in", icon: "arrow-right" },
  { id: "mobile", title: "Mobile apps", icon: "smartphone" },
  { id: "embed", title: "Embed sign-in", icon: "frame" },
  { id: "exchange", title: "Exchange the code", icon: "arrow-left-right" },
  { id: "profile", title: "Read the profile", icon: "user-round" },
  { id: "refresh", title: "Refresh and revoke", icon: "refresh-cw" },
  { id: "discovery", title: "Discovery", icon: "compass" },
  { id: "limits", title: "Limits", icon: "timer" },
] as const satisfies ReadonlyArray<{ id: string; title: string; icon: ListTabIcon }>;

export type DocumentationSectionId = (typeof documentationSections)[number]["id"];

export function isDocumentationSection(value: string): value is DocumentationSectionId {
  return documentationSections.some((section) => section.id === value);
}

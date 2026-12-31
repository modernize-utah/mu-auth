"use client";

import { Button } from "@/components/ui/button";
import { ProviderIcon } from "@/components/auth/provider-icon";
import type { Authenticator } from "@/lib/auth-providers";

export type SocialChoice = {
  authenticator: Authenticator;
  provider: string;
  label: string;
};

/** Follows Apple's guidelines: black on light, white on dark, system font, title at about 43% of the height. */
export function AppleButton({ disabled, onClick }: { disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={{ fontFamily: "-apple-system, BlinkMacSystemFont, system-ui, sans-serif" }}
      className="flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-black px-4 text-[19px] font-medium text-white outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 dark:bg-white dark:text-black"
    >
      <ProviderIcon provider="apple" className="size-5" />
      Continue with Apple
    </button>
  );
}

export function SocialButtons({
  social,
  pending,
  onSelect,
  lastMethod = null,
}: {
  social: SocialChoice[];
  pending: boolean;
  onSelect: (provider: SocialChoice) => void;
  lastMethod?: Authenticator | null;
}) {
  if (social.length === 0) {
    return null;
  }
  const apple = social.find((item) => item.authenticator === "apple");
  const others = social.filter((item) => item !== apple);
  const last = social.find((item) => item.authenticator === lastMethod);

  return (
    <div className="flex flex-col gap-3">
      {apple ? <AppleButton disabled={pending} onClick={() => onSelect(apple)} /> : null}
      {others.length > 0 ? (
        <ul className="flex flex-wrap items-center justify-center gap-2">
          {others.map((provider) => (
            <li key={provider.authenticator}>
              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={pending}
                aria-label={`Continue with ${provider.label}`}
                className="size-11"
                onClick={() => onSelect(provider)}
              >
                <ProviderIcon provider={provider.provider} />
                <span className="sr-only">{provider.label}</span>
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {last ? <p className="text-center text-xs text-muted-foreground">You last used {last.label} on this device.</p> : null}
    </div>
  );
}

import Link from "next/link";

const policies = [
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/data-deletion", label: "Data deletion" },
];

export const authControlClass = "h-11 px-3 text-base md:text-base";
export const authSubmitClass = "h-11 w-full text-base";

export function AuthScreen({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col bg-[oklch(0.975_0.01_250)] text-foreground dark:bg-[oklch(0.17_0.015_260)]">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-[30%] top-[4%] h-[82%] w-[62%] -rotate-6 rounded-[2.75rem] border border-foreground/10 bg-white/50 dark:bg-white/5" />
        <div className="absolute -right-[26%] top-[14%] h-[72%] w-[54%] rotate-6 rounded-[2.75rem] border border-foreground/10" />
      </div>
      <main id="main" className="relative flex w-full flex-1 flex-col items-center px-4 py-6 sm:px-6 sm:py-10">
        <div className="my-auto flex w-full max-w-[26.5rem] flex-col gap-6">{children}</div>
      </main>
    </div>
  );
}

export function AuthPolicies() {
  return (
    <nav aria-label="Policies" className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 px-2 text-sm text-muted-foreground">
      {policies.map((link, index) => (
        <span key={link.href} className="inline-flex items-center gap-2">
          {index > 0 ? <span aria-hidden="true">·</span> : null}
          <Link href={link.href} className="underline-offset-4 hover:text-foreground hover:underline">
            {link.label}
          </Link>
        </span>
      ))}
    </nav>
  );
}

export function AuthScreenFallback({ label }: { label: string }) {
  return (
    <AuthScreen>
      <p className="text-center text-sm text-muted-foreground">{label}</p>
    </AuthScreen>
  );
}

export function OrDivider() {
  return (
    <div className="flex items-center gap-3">
      <span className="h-px flex-1 bg-border" />
      <span className="text-xs tracking-wide text-muted-foreground">or</span>
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

export function PortalMark({ imageUrl, title }: { imageUrl: string | null; title: string }) {
  if (imageUrl) {
    return <img src={imageUrl} alt="" className="mb-4 size-12 rounded-xl object-cover" />;
  }
  return (
    <div
      className="mb-4 flex size-12 items-center justify-center rounded-xl bg-foreground text-sm font-semibold tracking-tight text-background"
      aria-hidden="true"
    >
      {title.slice(0, 1).toUpperCase()}
    </div>
  );
}

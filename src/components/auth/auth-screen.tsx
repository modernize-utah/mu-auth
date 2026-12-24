import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand-mark";
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from "@/components/ui/card";

const policies = [
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/data-deletion", label: "Data deletion" },
];

export const authControlClass = "h-11 px-3 text-base md:text-base";
export const authSubmitClass = "h-11 w-full text-base";

export function AuthScreen({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col bg-background text-foreground">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-[30%] top-[4%] h-[82%] w-[62%] -rotate-6 rounded-[2.75rem] border border-primary/15 bg-primary/5" />
        <div className="absolute -right-[26%] top-[14%] h-[72%] w-[54%] rotate-6 rounded-[2.75rem] border border-primary/10 bg-accent/70" />
      </div>
      <main id="main" className="relative flex w-full flex-1 flex-col items-center px-4 py-6 sm:px-6 sm:py-10">
        <div className="my-auto flex w-full max-w-[26.5rem] flex-col gap-6">{children}</div>
      </main>
    </div>
  );
}

export function AuthCard({
  imageUrl = null,
  heading,
  summary,
  footer,
  children,
}: {
  imageUrl?: string | null;
  heading: ReactNode;
  summary?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="w-full gap-0 rounded-2xl py-0 shadow-card ring-foreground/5">
      <CardHeader className="justify-items-center px-5 pt-8 pb-2 text-center sm:px-8">
        <PortalMark imageUrl={imageUrl} />
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{heading}</h1>
        {summary ? <CardDescription className="text-balance">{summary}</CardDescription> : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-5 pt-4 pb-6 sm:px-8">{children}</CardContent>
      {footer ? (
        <CardFooter className="justify-center px-5 py-4 text-center text-sm text-muted-foreground sm:px-8">{footer}</CardFooter>
      ) : null}
    </Card>
  );
}

export function AuthNotices({ error, message }: { error?: string | null; message?: string | null }) {
  return (
    <>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      ) : null}
    </>
  );
}

export function AuthCrossLink({ prompt, href, label }: { prompt: string; href: string; label: string }) {
  return (
    <p>
      {prompt}{" "}
      <Link href={href} className="font-medium text-foreground underline-offset-4 hover:underline">
        {label}
      </Link>
    </p>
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
      <p role="status" className="text-center text-sm text-muted-foreground">
        {label}
      </p>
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

export function PortalMark({ imageUrl }: { imageUrl: string | null }) {
  if (imageUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- client logos come from arbitrary https hosts
    return <img src={imageUrl} alt="" className="mb-4 size-12 rounded-xl object-cover" />;
  }
  return <BrandMark className="mb-4 h-16" />;
}

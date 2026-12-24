import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type PageWidth = "3xl" | "5xl";

/** The centered content column. Every signed-in and public page uses the same gutters and section gap. */
export function PageContainer({
  width = "3xl",
  className,
  children,
}: {
  width?: PageWidth;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full flex-col gap-6 px-4 py-6 md:px-6",
        width === "5xl" ? "max-w-5xl" : "max-w-3xl",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * The page's one `h1`. `page` is the app scale, and `hero` is for the home and legal pages.
 */
export function PageHeader({
  kicker,
  title,
  description,
  actions,
  size = "page",
  className,
}: {
  kicker?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  size?: "page" | "hero";
  className?: string;
}) {
  const hero = size === "hero";
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-4", className)}>
      <div className={cn("flex max-w-2xl flex-col", hero ? "gap-4" : "gap-1")}>
        {kicker ? <p className="text-sm font-medium text-muted-foreground">{kicker}</p> : null}
        <h1
          className={cn(
            "font-semibold tracking-tight text-balance",
            hero ? "text-4xl md:text-5xl" : "text-2xl",
          )}
        >
          {title}
        </h1>
        {description ? (
          <p className={cn("text-muted-foreground", hero ? "text-base leading-7" : "text-sm leading-6")}>{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

/** The `main` region for a public page between `PublicHeader` and `PublicFooter`. */
export function PublicMain({ children }: { children: ReactNode }) {
  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
      <PageContainer width="5xl" className="gap-10 py-12 md:py-16">
        {children}
      </PageContainer>
    </main>
  );
}

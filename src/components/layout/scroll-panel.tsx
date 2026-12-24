import { PageContainer, type PageWidth } from "@/components/layout/page";

/** The scrolling `main` region for a page inside the app shell or the public frame. */
export function ScrollPanel({
  children,
  width = "3xl",
  className,
}: {
  children: React.ReactNode;
  width?: PageWidth;
  className?: string;
}) {
  return (
    <main id="main" tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain outline-none">
      <PageContainer width={width} className={className}>
        {children}
      </PageContainer>
    </main>
  );
}

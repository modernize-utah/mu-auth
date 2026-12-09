import { cn } from "cn";

export function ScrollPanel({
  children,
  width = "3xl",
  className,
}: {
  children: React.ReactNode;
  width?: "3xl" | "5xl";
  className?: string;
}) {
  return (
    <main id="main" tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain outline-none">
      <div
        className={cn(
          "mx-auto flex w-full flex-col gap-6 p-4 md:p-6",
          width === "5xl" ? "max-w-5xl" : "max-w-3xl",
          className,
        )}
      >
        {children}
      </div>
    </main>
  );
}

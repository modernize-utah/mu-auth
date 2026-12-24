import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <img
      src="/logo.png"
      alt=""
      width={487}
      height={640}
      className={cn("h-8 w-auto shrink-0 self-start", className)}
    />
  );
}

import { useId, type ReactNode } from "react";

export function CodeBlock({ label, children }: { label: string; children: string }) {
  return (
    <pre tabIndex={0} aria-label={label} className="overflow-x-auto rounded-md border bg-muted p-4 text-xs leading-5">
      <code>{children}</code>
    </pre>
  );
}

/** A scrollable table with a caption for screen readers. Children are the `thead` and `tbody`. */
export function DocTable({ caption, children }: { caption: string; children: ReactNode }) {
  const captionId = useId();
  return (
    <div className="overflow-x-auto" tabIndex={0} aria-label={caption}>
      <table aria-labelledby={captionId}>
        <caption id={captionId} className="sr-only">
          {caption}
        </caption>
        {children}
      </table>
    </div>
  );
}

"use client";

import { Button } from "@/components/ui/button";

export type MethodChoice = {
  id: string;
  title: string;
  detail: string;
  badge?: string;
};

export function MethodChoices({
  choices,
  onSelect,
}: {
  choices: MethodChoice[];
  onSelect: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      {choices.map((choice) => {
        const detailId = `method-${choice.id}-detail`;
        // The detail sits outside the button so its name stays the short title; the overlay keeps the whole card clickable.
        return (
          <div
            key={choice.id}
            className="relative flex flex-col items-start gap-0.5 rounded-xl border border-border bg-background px-4 py-3 transition-colors hover:bg-muted has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
          >
            <button
              type="button"
              aria-describedby={detailId}
              onClick={() => onSelect(choice.id)}
              className="text-left text-sm font-medium text-foreground outline-none after:absolute after:inset-0 after:rounded-xl"
            >
              {choice.title}
            </button>
            <span id={detailId} className="text-sm text-muted-foreground">
              {choice.badge ? <span className="mr-1 font-medium text-foreground">{choice.badge}.</span> : null}
              {choice.detail}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function ChooseAnotherWay({ onClick }: { onClick: () => void }) {
  return (
    <Button type="button" variant="link" className="h-auto self-center px-1 py-1 text-sm" onClick={onClick}>
      Choose another way
    </Button>
  );
}

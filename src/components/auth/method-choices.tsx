"use client";

import { Button } from "@/components/ui/button";

export type MethodChoice = {
  id: string;
  title: string;
  detail: string;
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
        const titleId = `method-${choice.id}-title`;
        const detailId = `method-${choice.id}-detail`;
        return (
          <button
            key={choice.id}
            type="button"
            aria-labelledby={titleId}
            aria-describedby={detailId}
            onClick={() => onSelect(choice.id)}
            className="flex flex-col items-start gap-0.5 rounded-xl border border-border bg-background px-4 py-3 text-left transition-colors hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span id={titleId} className="text-sm font-medium text-foreground">
              {choice.title}
            </span>
            <span id={detailId} className="text-sm text-muted-foreground">
              {choice.detail}
            </span>
          </button>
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

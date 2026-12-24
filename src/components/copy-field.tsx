"use client";

import { useEffect, useRef, useState } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

async function writeClipboard(value: string) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return;
    }
  } catch {
    // The async clipboard API can reject without a permission. Fall through.
  }
  const area = document.createElement("textarea");
  area.value = value;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.top = "0";
  area.style.left = "0";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.focus();
  area.select();
  const copied = document.execCommand("copy");
  area.remove();
  if (!copied) {
    throw new Error("copy failed");
  }
}

export function CopyButton({ value, label, onCopied }: { value: string; label: string; onCopied?: () => void }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) {
        window.clearTimeout(timer.current);
      }
    };
  }, []);

  function flash(next: "copied" | "failed") {
    setStatus(next);
    if (timer.current) {
      window.clearTimeout(timer.current);
    }
    timer.current = window.setTimeout(() => setStatus("idle"), 2000);
  }

  async function onCopy() {
    try {
      await writeClipboard(value);
      flash("copied");
      onCopied?.();
    } catch {
      flash("failed");
    }
  }

  const text = { idle: "Copy", copied: "Copied", failed: "Copy failed" }[status];
  const accessible = {
    idle: `Copy ${label}`,
    copied: `${label} copied`,
    failed: `Could not copy ${label}`,
  }[status];

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="shrink-0"
        aria-label={accessible}
        onClick={() => {
          void onCopy();
        }}
      >
        {status === "copied" ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
        {text}
      </Button>
      <span role="status" className="sr-only">
        {status === "idle" ? "" : accessible}
      </span>
    </>
  );
}

export function CopyField({
  id,
  label,
  value,
  onCopied,
}: {
  id: string;
  label: string;
  value: string;
  onCopied?: () => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <Input id={id} readOnly value={value} autoComplete="off" spellCheck={false} className="font-mono" />
        <CopyButton value={value} label={label} onCopied={onCopied} />
      </div>
    </div>
  );
}

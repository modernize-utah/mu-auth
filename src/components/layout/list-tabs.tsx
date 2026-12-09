"use client";

import {
  AppWindowIcon,
  ArrowLeftRightIcon,
  ArrowRightIcon,
  BookOpenIcon,
  CompassIcon,
  FingerprintIcon,
  FrameIcon,
  KeyRoundIcon,
  LayoutGridIcon,
  Link2Icon,
  LogInIcon,
  PlusIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  TimerIcon,
  UserRoundIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { cn } from "cn";
import { Button } from "@/components/ui/button";

const listTabIcons = {
  "app-window": AppWindowIcon,
  "arrow-left-right": ArrowLeftRightIcon,
  "arrow-right": ArrowRightIcon,
  "book-open": BookOpenIcon,
  compass: CompassIcon,
  fingerprint: FingerprintIcon,
  frame: FrameIcon,
  "key-round": KeyRoundIcon,
  "layout-grid": LayoutGridIcon,
  "link-2": Link2Icon,
  "log-in": LogInIcon,
  plus: PlusIcon,
  "refresh-cw": RefreshCwIcon,
  "shield-check": ShieldCheckIcon,
  timer: TimerIcon,
  "user-round": UserRoundIcon,
} as const satisfies Record<string, LucideIcon>;

export type ListTabIcon = keyof typeof listTabIcons;

export type ListTabItem = {
  id: string;
  label: string;
  href: string;
  icon: ListTabIcon;
};

export function ListTabs({
  label,
  kicker,
  title,
  description,
  tabs,
  activeId,
  width = "3xl",
  children,
}: {
  label: string;
  kicker?: string;
  title: string;
  description?: string;
  tabs: ListTabItem[];
  activeId: string;
  width?: "3xl" | "5xl";
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <header className="shrink-0 border-b border-border px-4 py-4 md:px-6">
        {kicker ? <p className="text-sm font-medium text-muted-foreground">{kicker}</p> : null}
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p> : null}
      </header>
      <div className="flex min-h-0 flex-1">
        <nav aria-label={label} className="flex w-36 shrink-0 flex-col gap-1 overflow-hidden border-r border-border p-2 sm:w-52 md:w-60 md:p-3">
          {tabs.map((tab) => {
            const Icon = listTabIcons[tab.icon];
            const current = tab.id === activeId;
            return (
              <Button key={tab.id} variant={current ? "secondary" : "ghost"} className="w-full justify-start" asChild>
                <Link href={tab.href} aria-current={current ? "page" : undefined} title={tab.label}>
                  <Icon />
                  <span className="truncate">{tab.label}</span>
                </Link>
              </Button>
            );
          })}
        </nav>
        <main id="main" key={activeId} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain outline-none">
          <div
            className={cn(
              "mx-auto flex w-full flex-col gap-6 p-4 md:p-6",
              width === "5xl" ? "max-w-5xl" : "max-w-3xl",
            )}
          >
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

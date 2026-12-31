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
  SmartphoneIcon,
  TimerIcon,
  UserRoundIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { PageContainer, PageHeader, type PageWidth } from "@/components/layout/page";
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
  smartphone: SmartphoneIcon,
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
  footer,
  children,
}: {
  label: string;
  kicker?: string;
  title: string;
  description?: string;
  tabs: ListTabItem[];
  activeId: string;
  width?: PageWidth;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main id="main" tabIndex={-1} className="flex min-h-0 flex-1 flex-col overflow-hidden outline-none">
      <div className="shrink-0 border-b px-4 py-4 md:px-6">
        <PageHeader kicker={kicker} title={title} description={description} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
        <nav
          aria-label={label}
          className="flex shrink-0 gap-1 overflow-x-auto border-b p-2 sm:w-52 sm:flex-col sm:overflow-x-visible sm:overflow-y-auto sm:border-r sm:border-b-0 md:w-60 md:p-3"
        >
          {tabs.map((tab) => {
            const Icon = listTabIcons[tab.icon];
            const current = tab.id === activeId;
            return (
              <Button
                key={tab.id}
                variant={current ? "secondary" : "ghost"}
                className="h-11 shrink-0 justify-start sm:h-9 sm:w-full"
                asChild
              >
                <Link href={tab.href} aria-current={current ? "page" : undefined}>
                  <Icon aria-hidden />
                  <span className="sm:truncate">{tab.label}</span>
                </Link>
              </Button>
            );
          })}
        </nav>
        <div key={activeId} className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
          <PageContainer width={width}>{children}</PageContainer>
          {footer ? (
            <footer className="border-t">
              <PageContainer width={width}>{footer}</PageContainer>
            </footer>
          ) : null}
        </div>
      </div>
    </main>
  );
}

"use client";

import { BookOpenIcon, LayoutGridIcon, MenuIcon, MonitorIcon, PanelLeftIcon, UserRoundIcon, UsersIcon, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { BrandMark } from "@/components/brand-mark";
import { AccountMenu } from "@/components/layout/account-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { APP_NAME } from "@/lib/brand";
import { useUiStore } from "@/stores/ui-store";
import { cn } from "@/lib/utils";

const links: Array<{ href: string; label: string; icon: LucideIcon }> = [
  { href: "/app", label: "Accounts", icon: LayoutGridIcon },
  { href: "/app/directory", label: "Directory", icon: UsersIcon },
  { href: "/app/sessions", label: "Sessions", icon: MonitorIcon },
  { href: "/app/profile", label: "Profile", icon: UserRoundIcon },
  { href: "/documentation", label: "Documentation", icon: BookOpenIcon },
];

function currentLink(pathname: string, href: string) {
  if (href === "/app") {
    return pathname === "/app" || pathname === "/app/new" || pathname.startsWith("/app/accounts/");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLinks({
  id,
  collapsed = false,
  onNavigate,
}: {
  id?: string;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return (
    <nav id={id} aria-label="Application" className="flex flex-col gap-1">
      {links.map((link) => {
        const current = currentLink(pathname, link.href);
        const Icon = link.icon;
        return (
          <Button
            key={link.href}
            variant={current ? "secondary" : "ghost"}
            className={cn("h-11 w-full md:h-9", collapsed ? "justify-center px-0" : "justify-start")}
            asChild
          >
            <Link
              href={link.href}
              aria-current={current ? "page" : undefined}
              title={collapsed ? link.label : undefined}
              onClick={onNavigate}
            >
              <Icon aria-hidden />
              <span className={cn("truncate", collapsed && "sr-only")}>{link.label}</span>
            </Link>
          </Button>
        );
      })}
    </nav>
  );
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const open = useUiStore((state) => state.navigationOpen);
  const setOpen = useUiStore((state) => state.setNavigationOpen);
  const collapsed = useUiStore((state) => state.navigationCollapsed);
  const setCollapsed = useUiStore((state) => state.setNavigationCollapsed);
  const toggleCollapsed = useUiStore((state) => state.toggleNavigationCollapsed);

  useEffect(() => {
    try {
      if (window.localStorage.getItem("mu-auth:nav-collapsed") === "true") {
        setCollapsed(true);
      }
    } catch {
      // Storage can be unavailable. The navigation stays expanded.
    }
  }, [setCollapsed]);

  useEffect(() => {
    setOpen(false);
  }, [pathname, setOpen]);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3 md:px-4">
        <Button type="button" variant="outline" size="icon-lg" className="md:hidden" aria-label="Open navigation" onClick={() => setOpen(true)}>
          <MenuIcon aria-hidden />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon-lg"
          className="hidden md:inline-flex"
          aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
          aria-expanded={!collapsed}
          aria-controls="app-navigation"
          onClick={toggleCollapsed}
        >
          <PanelLeftIcon aria-hidden />
        </Button>
        <Link href="/" className="flex min-w-0 items-center gap-2 text-sm font-semibold tracking-tight">
          <BrandMark />
          <span className="truncate">{APP_NAME}</span>
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          <AccountMenu />
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <aside className={cn("hidden shrink-0 overflow-hidden border-r border-border transition-[width] duration-200 ease-out md:block", collapsed ? "w-16" : "w-60")}>
          <div className={cn("p-3", collapsed && "px-2")}>
            <NavLinks id="app-navigation" collapsed={collapsed} />
          </div>
        </aside>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{children}</div>
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left">
          <SheetHeader>
            <SheetTitle>{APP_NAME}</SheetTitle>
          </SheetHeader>
          <div className="px-4">
            <NavLinks onNavigate={() => setOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

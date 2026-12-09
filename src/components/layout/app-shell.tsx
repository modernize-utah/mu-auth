"use client";

import { MenuIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandMark } from "@/components/brand-mark";
import { AccountMenu } from "@/components/layout/account-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useUiStore } from "@/stores/ui-store";

const links = [
  { href: "/app", label: "Accounts" },
  { href: "/app/directory", label: "Directory" },
  { href: "/app/sessions", label: "Sessions" },
  { href: "/app/profile", label: "Profile" },
  { href: "/documentation", label: "Documentation" },
];

function currentLink(pathname: string, href: string) {
  if (href === "/app") {
    return pathname === "/app" || pathname.startsWith("/app/accounts/");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Application" className="flex flex-col gap-1">
      {links.map((link) => {
        const current = currentLink(pathname, link.href);
        return (
          <Button
            key={link.href}
            variant={current ? "secondary" : "ghost"}
            className="justify-start"
            asChild
          >
            <Link href={link.href} aria-current={current ? "page" : undefined} onClick={onNavigate}>
              {link.label}
            </Link>
          </Button>
        );
      })}
    </nav>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const open = useUiStore((state) => state.navigationOpen);
  const setOpen = useUiStore((state) => state.setNavigationOpen);

  return (
    <div className="flex min-h-full flex-1">
      <aside className="hidden w-60 shrink-0 border-r border-border p-4 md:block">
        <Link href="/" className="mb-4 flex items-center gap-2 px-2.5 text-sm font-semibold">
          <BrandMark />
          Modernize Utah
        </Link>
        <NavLinks />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between gap-3 border-b border-border px-4 md:px-6">
          <div className="flex items-center gap-2 md:hidden">
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger asChild>
                <Button type="button" variant="outline" size="icon" aria-label="Open navigation">
                  <MenuIcon />
                </Button>
              </SheetTrigger>
              <SheetContent side="left">
                <SheetHeader>
                  <SheetTitle>Modernize Utah</SheetTitle>
                </SheetHeader>
                <div className="px-4">
                  <NavLinks onNavigate={() => setOpen(false)} />
                </div>
              </SheetContent>
            </Sheet>
            <Link href="/" className="flex items-center gap-2 text-sm font-semibold">
              <BrandMark className="h-7" />
              Modernize Utah
            </Link>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <AccountMenu />
          </div>
        </header>
        <main id="main" className="flex-1 p-4 md:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}

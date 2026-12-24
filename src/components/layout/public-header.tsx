"use client";

import { MenuIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/brand";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const links = [
  { href: "/documentation", label: "Documentation" },
  { href: "/sign-in", label: "Sign in" },
];

function currentPath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function PublicFrameFallback() {
  return (
    <header className="shrink-0 border-b border-border">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center px-4 md:px-6">
        <p className="flex items-center gap-2 text-sm font-semibold tracking-tight">
          <BrandMark />
          {APP_NAME}
        </p>
      </div>
    </header>
  );
}

export function PublicHeader() {
  const pathname = usePathname();
  return (
    <header className="shrink-0 border-b border-border">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-3 px-4 md:px-6">
        <Link href="/" className="flex items-center gap-2 text-sm font-semibold tracking-tight">
          <BrandMark />
          {APP_NAME}
        </Link>
        <nav aria-label="Primary" className="hidden items-center gap-2 md:flex">
          {links.map((link) => (
            <Button key={link.href} variant="ghost" asChild>
              <Link href={link.href} aria-current={currentPath(pathname, link.href) ? "page" : undefined}>
                {link.label}
              </Link>
            </Button>
          ))}
          <ThemeToggle />
        </nav>
        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle />
          <Sheet>
            <SheetTrigger asChild>
              <Button type="button" variant="outline" size="icon-lg" aria-label="Open menu">
                <MenuIcon aria-hidden />
              </Button>
            </SheetTrigger>
            <SheetContent side="right">
              <SheetHeader>
                <SheetTitle>Menu</SheetTitle>
              </SheetHeader>
              <nav aria-label="Mobile" className="flex flex-col gap-2 px-4">
                {links.map((link) => (
                  <Button key={link.href} variant="ghost" className="h-11 justify-start" asChild>
                    <Link href={link.href} aria-current={currentPath(pathname, link.href) ? "page" : undefined}>
                      {link.label}
                    </Link>
                  </Button>
                ))}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}

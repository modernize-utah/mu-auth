import Link from "next/link";
import { PageHeader } from "@/components/layout/page";

const links = [
  { href: "/privacy", label: "Privacy policy" },
  { href: "/terms", label: "Terms of service" },
  { href: "/data-deletion", label: "Data deletion" },
];

export function PolicyLinks() {
  return (
    <nav aria-label="Policies" className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
      {links.map((link) => (
        <Link key={link.href} href={link.href} className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          {link.label}
        </Link>
      ))}
    </nav>
  );
}

export function PublicFooter() {
  return (
    <footer className="mt-auto shrink-0 border-t border-border">
      <div className="mx-auto w-full max-w-5xl px-4 py-6 md:px-6">
        <PolicyLinks />
      </div>
    </footer>
  );
}

export function LegalArticle({
  kicker,
  title,
  lede,
  children,
}: {
  kicker: string;
  title: string;
  lede: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <PageHeader size="hero" kicker={kicker} title={title} description={lede} />
      <div className="legal-prose">{children}</div>
    </>
  );
}

import Link from "next/link";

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
      <header className="flex max-w-2xl flex-col gap-4">
        <p className="text-sm font-medium text-muted-foreground">{kicker}</p>
        <h1 className="text-4xl font-semibold tracking-tight text-balance">{title}</h1>
        <p className="text-base leading-7 text-muted-foreground">{lede}</p>
      </header>
      <div className="flex max-w-2xl flex-col gap-8 text-sm leading-6 [&_a]:underline [&_a]:underline-offset-4 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-2 [&_ul]:pl-5">
        {children}
      </div>
    </>
  );
}

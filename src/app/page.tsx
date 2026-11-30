import { Suspense } from "react";
import { PublicHeader } from "@/components/layout/public-header";
import { TenantBrandStyle } from "@/components/tenant-brand";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const layers = [
  { title: "Schema", body: "Prisma models, migrations, and forced row-level security." },
  { title: "API and MCP", body: "Hono for external clients and an MCP server over the same services." },
  { title: "Backend for frontend", body: "Session-scoped routes used only by this web app." },
  { title: "Interface", body: "Layouts, hooks, and views. Public pages render on the server." },
];

export default function HomePage() {
  return (
    <>
      <Suspense fallback={null}>
        <TenantBrandStyle />
      </Suspense>
      <PublicHeader />
      <main id="main" className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-12 px-4 py-12 md:px-6 md:py-16">
        <section className="flex flex-col gap-4">
          <Badge variant="secondary">Vercel · Next.js · Postgres</Badge>
          <h1 className="max-w-2xl text-4xl font-semibold tracking-tight text-balance md:text-5xl">
            A multi-tenant web app starter
          </h1>
          <p className="max-w-2xl text-base leading-7 text-muted-foreground">
            Public pages are rendered on the server. After sign-in, the workspace loads data in the
            browser, the way a single-page app does. Every tenant-owned row is filtered in the query
            and again in Postgres.
          </p>
        </section>
        <section id="layers" className="grid gap-4 sm:grid-cols-2" aria-labelledby="layers-heading">
          <h2 id="layers-heading" className="sr-only">
            Build layers
          </h2>
          {layers.map((layer) => (
            <Card key={layer.title}>
              <CardHeader>
                <CardTitle>{layer.title}</CardTitle>
                <CardDescription>{layer.body}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </section>
      </main>
    </>
  );
}

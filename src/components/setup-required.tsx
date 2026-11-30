import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function SetupRequired({ title = "Connect this app" }: { title?: string }) {
  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-1 items-center p-6">
      <Card className="w-full">
        <CardHeader>
          <CardTitle>
            <h1 className="text-base leading-snug font-medium">{title}</h1>
          </CardTitle>
          <CardDescription>
            Accounts are stored in this app&apos;s Postgres database. Copy .env.example to .env.local
            and follow docs/setup.md.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>DATABASE_URL</li>
            <li>BETTER_AUTH_SECRET</li>
            <li>BETTER_AUTH_URL</li>
          </ul>
        </CardContent>
      </Card>
    </main>
  );
}

import { AuthCard, AuthScreen } from "@/components/auth/auth-screen";

const REQUIRED_ENV = ["DATABASE_URL", "BETTER_AUTH_SECRET", "BETTER_AUTH_URL"];

export function SetupRequired({ title = "Connect this app" }: { title?: string }) {
  return (
    <AuthScreen>
      <AuthCard
        heading={title}
        summary="Accounts are stored in this app's Postgres database. Copy .env.example to .env.local and follow docs/setup.md."
      >
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted-foreground">
          {REQUIRED_ENV.map((name) => (
            <li key={name}>
              <code className="font-mono">{name}</code>
            </li>
          ))}
        </ul>
      </AuthCard>
    </AuthScreen>
  );
}

import type { ReactNode } from "react";
import { authorizeFieldsFromPath, authorizeParams, type AuthorizeFields } from "@/lib/authorize-params";

export function AuthorizeForm({
  fields,
  reauth,
  action,
  className,
  children,
}: {
  fields: AuthorizeFields;
  reauth?: string | null;
  action?: "cancel";
  className?: string;
  children: ReactNode;
}) {
  return (
    <form method="post" action="/oauth/approve" className={className}>
      {authorizeParams(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {reauth ? <input type="hidden" name="reauth" value={reauth} /> : null}
      {action ? <input type="hidden" name="decision" value={action} /> : null}
      {children}
    </form>
  );
}

/** Returns the person to the application that started this sign-in. */
export function CancelSignIn({ returnTo }: { returnTo: string | null }) {
  const fields = authorizeFieldsFromPath(returnTo);
  if (!fields) {
    return null;
  }
  return (
    <AuthorizeForm fields={fields} action="cancel" className="text-center text-sm text-muted-foreground">
      <button type="submit" className="font-medium text-foreground underline-offset-4 hover:underline">
        Cancel and return to the app
      </button>
    </AuthorizeForm>
  );
}

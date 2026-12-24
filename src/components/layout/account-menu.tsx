"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

export function AccountMenu() {
  const router = useRouter();
  const { data } = authClient.useSession();
  const [pending, setPending] = useState(false);

  return (
    <div className="flex items-center gap-2">
      {data?.user.email ? (
        <p className="hidden max-w-40 truncate text-sm text-muted-foreground sm:block" title={data.user.email}>
          {data.user.email}
        </p>
      ) : null}
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        onClick={() => {
          setPending(true);
          void authClient.signOut().finally(() => {
            router.push("/");
            router.refresh();
          });
        }}
      >
        {pending ? "Signing out…" : "Sign out"}
      </Button>
    </div>
  );
}

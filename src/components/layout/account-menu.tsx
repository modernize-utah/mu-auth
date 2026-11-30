"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

export function AccountMenu() {
  const router = useRouter();
  const { data } = authClient.useSession();

  return (
    <div className="flex items-center gap-2">
      {data?.user.email ? (
        <p className="hidden max-w-40 truncate text-sm text-muted-foreground sm:block">{data.user.email}</p>
      ) : null}
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          void authClient.signOut().then(() => {
            router.push("/");
            router.refresh();
          });
        }}
      >
        Sign out
      </Button>
    </div>
  );
}

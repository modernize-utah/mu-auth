import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppLayout } from "@/components/layout/app-layout";
import { SetupRequired } from "@/components/setup-required";
import { Skeleton } from "@/components/ui/skeleton";
import { getAuth } from "@/server/auth/auth";

export const instant = false;

export default function ProductLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Skeleton className="m-6 h-40 w-[calc(100%-3rem)]" />}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}

async function Gate({ children }: { children: React.ReactNode }) {
  const current = getAuth();
  if (!current) {
    return <SetupRequired title="Sign-in needs a database" />;
  }

  const session = await current.api.getSession({ headers: await headers() });
  if (!session) {
    redirect("/sign-in");
  }

  return <AppLayout>{children}</AppLayout>;
}

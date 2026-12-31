import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthCard, AuthScreen, AuthScreenFallback } from "@/components/auth/auth-screen";
import { ApproveEmailPanel } from "@/components/auth/setup-panels";
import { authConfigured } from "@/server/auth/auth";
import { challenges } from "@/server/auth/identity-store";

export const metadata: Metadata = { title: "Approve sign-in", referrer: "no-referrer", robots: { index: false } };

type Props = { searchParams: Promise<{ token?: string | string[] }> };

async function ApproveGate({ searchParams }: Props) {
  await connection();
  const { token } = await searchParams;
  const link = typeof token === "string" && authConfigured() ? await challenges().describeLink(token).catch(() => null) : null;
  if (!link || typeof token !== "string") {
    return (
      <AuthScreen>
        <AuthCard heading="This link has expired" summary="Go back to the sign-in screen and ask for a new email.">
          {null}
        </AuthCard>
      </AuthScreen>
    );
  }
  return <ApproveEmailPanel token={token} {...link} />;
}

export default function ApproveEmailPage(props: Props) {
  return (
    <Suspense fallback={<AuthScreenFallback label="Loading" />}>
      <ApproveGate {...props} />
    </Suspense>
  );
}

import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { LegalArticle, PublicFooter } from "@/components/layout/legal-article";
import { PublicFrameFallback, PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import { readPublicSession } from "@/server/auth/public-session";
import { PublicMain } from "@/components/layout/page";

export const metadata: Metadata = {
  title: "Data deletion",
  description: "Delete the identity Modernize Utah stores for you.",
};

export const instant = false;

export default function DataDeletionPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<PublicFrameFallback />}>
      <DataDeletionScreen searchParams={searchParams} />
    </Suspense>
  );
}

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

async function DataDeletionScreen({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const session = await readPublicSession();
  const error = first(params.error);
  return (
    <>
      <PublicHeader />
      <PublicMain>
        <LegalArticle
          kicker="Privacy"
          title="Delete your information"
          lede="This removes the identity Modernize Utah stores for you. It does not delete an application that still has other members."
        >
          <section className="flex flex-col gap-3">
            <h2>What is deleted</h2>
            <ul>
              <li>Your name, email address, username, profile image, and password.</li>
              <li>Passkeys, authenticator setup, and Apple, Facebook, and other provider connections. Sign in with Apple access is revoked.</li>
              <li>Child accounts that belong to you.</li>
              <li>Portal sessions and application sessions.</li>
              <li>An application where you are the only member, including its client, settings, and stored images.</li>
            </ul>
            <p>An application with other members stays. Your membership on that application is removed.</p>
            <p>Applications you used are notified so they can delete their own data. To leave only one application, open <Link href="/account">your account</Link>.</p>
          </section>
          <section className="flex flex-col gap-3">
            <h2>Delete from Facebook</h2>
            <p>
              In Facebook, open Settings and privacy, then Apps and websites, and remove MU Auth. Facebook notifies
              this portal, and the identity connected to that Facebook account is deleted. You can then open the status
              link Facebook gives you.
            </p>
          </section>
          <section className="flex flex-col gap-3">
            <h2>Delete from this site</h2>
            {error ? (
              <p role="alert" className="text-destructive">
                {error === "confirmation_required"
                  ? "Confirm deletion before continuing."
                  : "Your information could not be deleted. Sign in and try again."}
              </p>
            ) : null}
            {session ? (
              <Button asChild variant="destructive" className="w-fit">
                <Link href="/account/delete">Review and delete my account</Link>
              </Button>
            ) : (
              <p>
                <Link href="/account/delete">Sign in</Link> with the identity you want to delete.
              </p>
            )}
          </section>
        </LegalArticle>
      </PublicMain>
      <PublicFooter />
    </>
  );
}

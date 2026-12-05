import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { LegalArticle, PublicFooter } from "@/components/layout/legal-article";
import { PublicFrameFallback, PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import { readPublicSession } from "@/server/auth/public-session";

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
      <main id="main" className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-10 px-4 py-12 md:px-6 md:py-16">
        <LegalArticle
          kicker="Privacy"
          title="Delete your information"
          lede="This removes the identity Modernize Utah stores for you. It does not delete an application that still has other members."
        >
          <section className="flex flex-col gap-3">
            <h2>What is deleted</h2>
            <ul>
              <li>Your name, email address, username, profile image, and password.</li>
              <li>Facebook, Instagram, and other provider connections, including stored tokens.</li>
              <li>Portal sessions and application sessions.</li>
              <li>An application where you are the only member, including its client and settings.</li>
            </ul>
            <p>An application with other members stays. Your membership on that application is removed.</p>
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
              <form method="post" action="/data-deletion/callback" className="flex flex-col gap-4">
                <input type="hidden" name="response" value="redirect" />
                <div className="flex items-start gap-3">
                  <input
                    id="confirm-delete"
                    name="confirm"
                    type="checkbox"
                    value="yes"
                    required
                    className="mt-1 size-4 accent-foreground"
                  />
                  <label htmlFor="confirm-delete" className="leading-6">
                    Delete my information for {session.email}. This cannot be undone.
                  </label>
                </div>
                <Button type="submit" variant="destructive" className="w-fit">
                  Delete my information
                </Button>
              </form>
            ) : (
              <p>
                <Link href="/sign-in">Sign in</Link> with the identity you want to delete, then return to this page.
              </p>
            )}
          </section>
        </LegalArticle>
      </main>
      <PublicFooter />
    </>
  );
}

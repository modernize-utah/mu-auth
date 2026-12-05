import { Suspense } from "react";
import type { Metadata } from "next";
import { LegalArticle, PublicFooter } from "@/components/layout/legal-article";
import { PublicFrameFallback, PublicHeader } from "@/components/layout/public-header";
import { deletionConfirmationIsValid } from "@/server/privacy/data-deletion";

export const metadata: Metadata = {
  title: "Deletion status",
  description: "Status of a request to delete a Modernize Utah identity.",
};

export const instant = false;

export default function DeletionStatusPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<PublicFrameFallback />}>
      <DeletionStatus searchParams={searchParams} />
    </Suspense>
  );
}

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

async function DeletionStatus({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const code = first(params.code) ?? "";
  const secret = process.env.BETTER_AUTH_SECRET;
  const completed = Boolean(secret && code && deletionConfirmationIsValid(code, secret));

  return (
    <>
      <PublicHeader />
      <main id="main" className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-10 px-4 py-12 md:px-6 md:py-16">
        <LegalArticle
          kicker="Privacy"
          title="Deletion status"
          lede={
            completed
              ? "This deletion request is complete. The connected identity has been removed."
              : "We could not find a deletion request for that code."
          }
        >
          {completed ? (
            <p>
              Confirmation code <span className="font-mono">{code}</span>
            </p>
          ) : (
            <p>Check the code from your deletion request and open the status link again.</p>
          )}
        </LegalArticle>
      </main>
      <PublicFooter />
    </>
  );
}

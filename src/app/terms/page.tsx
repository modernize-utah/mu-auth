import type { Metadata } from "next";
import Link from "next/link";
import { LegalArticle, PublicFooter } from "@/components/layout/legal-article";
import { PublicHeader } from "@/components/layout/public-header";

export const metadata: Metadata = {
  title: "Terms of service",
  description: "The terms for using Modernize Utah sign-in.",
};

export default function TermsPage() {
  return (
    <>
      <PublicHeader />
      <main id="main" className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-10 px-4 py-12 md:px-6 md:py-16">
        <LegalArticle
          kicker="Terms"
          title="Terms of service"
          lede="These terms cover the Modernize Utah sign-in portal at mu-auth.org. Each application you approve has its own session."
        >
          <section className="flex flex-col gap-3">
            <h2>The portal</h2>
            <p>
              One person has one identity. An application is an account with its own client, approved domains, and
              callback URLs. Signing in to one application does not replace the session for another.
            </p>
          </section>
          <section className="flex flex-col gap-3">
            <h2>Your identity</h2>
            <p>
              You are responsible for the email address, password, and social accounts you use here. Passwords must be
              12 to 128 characters. Do not register an application for a domain you do not control.
            </p>
          </section>
          <section className="flex flex-col gap-3">
            <h2>Applications</h2>
            <p>
              Applications sign people in with the OAuth 2.1 authorization-code flow and PKCE. An application may only
              request the profile of a person who approved it. Client secrets must stay on the application server.
            </p>
          </section>
          <section className="flex flex-col gap-3">
            <h2>Ending use</h2>
            <p>
              You can delete your information at any time from the <Link href="/data-deletion">data deletion</Link> page.
              We may suspend an identity or application that disrupts the portal or misuses another person’s session.
            </p>
          </section>
        </LegalArticle>
      </main>
      <PublicFooter />
    </>
  );
}

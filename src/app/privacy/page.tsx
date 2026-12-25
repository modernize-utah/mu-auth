import type { Metadata } from "next";
import Link from "next/link";
import { LegalArticle, PublicFooter } from "@/components/layout/legal-article";
import { PublicHeader } from "@/components/layout/public-header";
import { PublicMain } from "@/components/layout/page";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What Modernize Utah stores when you sign in, and how to remove it.",
};

export default function PrivacyPage() {
  return (
    <>
      <PublicHeader />
      <PublicMain>
        <LegalArticle
          kicker="Privacy"
          title="Privacy policy"
          lede="Modernize Utah is the shared sign-in for Modernize Utah applications. This page describes the information this portal keeps about a person."
        >
          <section className="flex flex-col gap-3">
            <h2>Information we store</h2>
            <ul>
              <li>Name, email address, username, and profile image.</li>
              <li>A password hash, when you create a password.</li>
              <li>The provider you used to sign in, including that provider’s account id and the tokens needed to keep the connection.</li>
              <li>Sign-in sessions, including the IP address and browser that started the session.</li>
              <li>Applications you register, including their name, description, image, approved domains, callback URLs, and email allowlist.</li>
            </ul>
          </section>
          <section className="flex flex-col gap-3">
            <h2>How we use it</h2>
            <p>
              We use this information to sign you in, to keep a separate session for each application, and to send magic
              links and email codes you request. When you approve an application, that application receives the profile
              scopes it requested. We do not sell this information.
            </p>
          </section>
          <section className="flex flex-col gap-3">
            <h2>Facebook and Instagram</h2>
            <p>
              If you continue with Facebook, Meta shares your name, email address, and profile with this portal. The
              app is shown in Facebook as MU Auth. Instagram sign-in uses the Instagram account id and username.
              Removing the app in Facebook or Instagram settings asks this portal to delete the connected identity.
            </p>
          </section>
          <section className="flex flex-col gap-3">
            <h2>How long we keep it</h2>
            <p>
              We keep the identity until you delete it. Application sessions expire after 30 days. Access tokens stay
              valid while that application session is active. ID tokens expire after 15 minutes. Email codes expire after
              5 minutes.
            </p>
          </section>
          <section className="flex flex-col gap-3">
            <h2>Deleting your information</h2>
            <p>
              You can delete your identity from the <Link href="/data-deletion">data deletion</Link> page. That removes
              your profile, password, provider connections, and sessions. An application is removed only when you are
              its only member. Applications with other members stay, and your membership is removed.
            </p>
          </section>
        </LegalArticle>
      </PublicMain>
      <PublicFooter />
    </>
  );
}

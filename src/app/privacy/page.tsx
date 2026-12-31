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
              <li>Name, email address, whether that address is verified, username, and profile image.</li>
              <li>A password hash, when you create a password, and an encrypted authenticator secret and backup codes when you add an authenticator app.</li>
              <li>The provider you used to sign in and that provider’s account id. We do not keep access tokens from social providers. For Apple, we keep one encrypted token so we can revoke the connection when you disconnect Apple or delete your account.</li>
              <li>Sign-in sessions, including how and when you signed in and the IP address and browser that started the session.</li>
              <li>A list of the applications you have signed in to, so we can tell them when you disconnect or delete your account.</li>
              <li>A cookie that remembers the last sign-in method used in this browser.</li>
              <li>Applications you register, including their name, description, image, approved domains, callback URLs, and email allowlist.</li>
            </ul>
          </section>
          <section className="flex flex-col gap-3">
            <h2>How we use it</h2>
            <p>
              We use this information only to sign you in, protect your account, keep a separate session for each
              application, and send the sign-in links, email codes, and security notices you request. When you approve an
              application, that application receives the information listed on its approval screen. We do not sell this
              information, use it for advertising, or use it to track you across other companies’ apps and websites.
            </p>
          </section>
          <section className="flex flex-col gap-3">
            <h2>Sign in with Apple and private relay email</h2>
            <p>
              If you continue with Apple, Apple shares an account id, an email address, and, the first time, the name you
              choose to share. If you choose Hide My Email, we receive and store an Apple private relay address instead of
              your real one, and Apple forwards our sign-in email to you. Applications you approve receive that relay
              address. Apple tells us when you stop using Sign in with Apple here, delete your Apple Account, or turn
              forwarding off or on. When you stop using it, we end the sessions you started with Apple. When you delete
              your Apple Account, we also remove the connection.
            </p>
          </section>
          <section className="flex flex-col gap-3">
            <h2>Passkeys</h2>
            <p>
              For each passkey we store its public key, a credential id, the name you give it, and the type of passkey
              provider. The private key stays on your device or with your password manager. Face ID, Touch ID, and other
              biometric checks happen on your device, and we never receive biometric data.
            </p>
          </section>
          <section className="flex flex-col gap-3">
            <h2>Child accounts</h2>
            <p>
              A parent can create a child account through an application. We store the child’s name, the email address
              or sign-in name the parent chose, a password hash, a pincode hash if one is set, and the link to the
              parent’s account. The parent decides whether the child may sign in to applications and can delete the child
              account at any time. Deleting the parent’s account also deletes their child accounts.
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
              We keep the identity until you delete it. Application sessions expire after 30 days. Mobile app sessions
              are extended when used, up to 90 days, and their access tokens expire after 15 minutes. Other access tokens
              stay valid while that application session is active. ID tokens expire after 15 minutes. Email codes and
              links expire after 10 minutes.
            </p>
          </section>
          <section className="flex flex-col gap-3">
            <h2>Deleting your information</h2>
            <p>
              You can disconnect one application or delete your identity from <Link href="/account/delete">your account</Link> or
              the <Link href="/data-deletion">data deletion</Link> page. Deleting removes your profile, password,
              passkeys, provider connections, and sessions in every application. We notify applications that have asked
              to be told, and each application is responsible for deleting the data it keeps. An application you own is
              removed, with its stored images, only when you are its only member. Applications with other members stay,
              and your membership is removed.
            </p>
          </section>
        </LegalArticle>
      </PublicMain>
      <PublicFooter />
    </>
  );
}

import Link from "next/link";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <>
      <PublicHeader />
      <main id="main" className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-16 md:px-6">
        <section className="flex max-w-2xl flex-col gap-4">
          <h1 className="text-4xl font-semibold tracking-tight text-balance md:text-5xl">
            One sign-in for Modernize Utah
          </h1>
          <p className="text-base leading-7 text-muted-foreground">
            This portal is the shared identity for Modernize Utah applications. A person signs in here
            once. Each application receives its own authorization and keeps its own session.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/sign-in">Sign in</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/sign-up">Create an identity</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/documentation">Documentation</Link>
            </Button>
          </div>
        </section>
      </main>
    </>
  );
}

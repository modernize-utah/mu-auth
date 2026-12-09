import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocumentationPage, isDocumentationSection } from "@/components/views/documentation-view";

export const metadata: Metadata = {
  title: "Documentation",
  description:
    "How to sign in with Modernize Utah, register an application, complete the OAuth 2.1 authorization-code flow, and embed sign-in in an iframe.",
};

export const instant = false;

export default async function DocumentationSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!isDocumentationSection(section)) {
    notFound();
  }
  return <DocumentationPage section={section} />;
}

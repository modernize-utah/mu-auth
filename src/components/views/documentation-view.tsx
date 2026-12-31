import { MobileSection } from "@/components/documentation/mobile-section";
import type { ComponentType } from "react";
import {
  AuthorizeSection,
  DiscoverySection,
  EmbedSection,
  ExchangeSection,
  LimitsSection,
  ProfileSection,
  RefreshSection,
  RegisterSection,
  SignInSection,
} from "@/components/documentation/sections";
import { documentationSections, type DocumentationSectionId } from "@/lib/documentation-sections";

const SECTION_CONTENT: Record<DocumentationSectionId, ComponentType> = {
  "sign-in": SignInSection,
  register: RegisterSection,
  authorize: AuthorizeSection,
  mobile: MobileSection,
  embed: EmbedSection,
  exchange: ExchangeSection,
  profile: ProfileSection,
  refresh: RefreshSection,
  discovery: DiscoverySection,
  limits: LimitsSection,
};

export function DocumentationContent({ section }: { section: DocumentationSectionId }) {
  const Content = SECTION_CONTENT[section];
  const title = documentationSections.find((item) => item.id === section)?.title;
  return (
    <section id={section} className="docs-prose">
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      <Content />
    </section>
  );
}

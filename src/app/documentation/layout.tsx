import { AppLayout } from "@/components/layout/app-layout";
import { PolicyLinks } from "@/components/layout/legal-article";
import { PublicHeader } from "@/components/layout/public-header";
import { DocumentationFrame } from "@/components/views/documentation-frame";
import { readPublicSession } from "@/server/auth/public-session";

export const instant = false;

export default async function DocumentationLayout({ children }: { children: React.ReactNode }) {
  const session = await readPublicSession();
  if (session) {
    return (
      <AppLayout>
        <DocumentationFrame>{children}</DocumentationFrame>
      </AppLayout>
    );
  }
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <PublicHeader />
      <DocumentationFrame footer={<PolicyLinks />}>{children}</DocumentationFrame>
    </div>
  );
}

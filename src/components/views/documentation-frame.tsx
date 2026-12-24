"use client";

import { usePathname } from "next/navigation";
import { ListTabs } from "@/components/layout/list-tabs";
import { documentationSections, isDocumentationSection } from "@/lib/documentation-sections";

export function DocumentationFrame({ footer, children }: { footer?: React.ReactNode; children: React.ReactNode }) {
  const pathname = usePathname();
  const segment = pathname.split("/").filter(Boolean).at(-1) ?? "sign-in";
  const activeId = isDocumentationSection(segment) ? segment : "sign-in";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ListTabs
        kicker="Documentation"
        label="Documentation"
        title="Use Modernize Utah sign-in"
        tabs={documentationSections.map((item) => ({
          id: item.id,
          label: item.title,
          href: `/documentation/${item.id}`,
          icon: item.icon,
        }))}
        activeId={activeId}
        width="5xl"
        footer={footer}
      >
        {children}
      </ListTabs>
    </div>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccountSettingsView } from "@/components/views/account-settings-view";
import { isAccountSection } from "@/lib/app-sections";

export const metadata: Metadata = { title: "Account" };
export const instant = false;

export default async function AccountSectionPage({
  params,
}: {
  params: Promise<{ accountId: string; section: string }>;
}) {
  const { accountId, section } = await params;
  if (!isAccountSection(section)) {
    notFound();
  }
  return <AccountSettingsView accountId={accountId} section={section} />;
}

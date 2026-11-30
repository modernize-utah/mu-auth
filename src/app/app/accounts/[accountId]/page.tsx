import type { Metadata } from "next";
import { AccountSettingsView } from "@/components/views/account-settings-view";

export const metadata: Metadata = { title: "Account" };
export const instant = false;

export default async function AccountPage({ params }: { params: Promise<{ accountId: string }> }) {
  const { accountId } = await params;
  return <AccountSettingsView accountId={accountId} />;
}

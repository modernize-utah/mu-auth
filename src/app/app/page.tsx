import type { Metadata } from "next";
import { AccountsView } from "@/components/views/accounts-view";

export const metadata: Metadata = { title: "Accounts" };
export const instant = false;

export default function OverviewPage() {
  return <AccountsView section="accounts" />;
}

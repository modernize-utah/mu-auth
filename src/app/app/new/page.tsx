import type { Metadata } from "next";
import { AccountsView } from "@/components/views/accounts-view";

export const metadata: Metadata = { title: "Create an account" };
export const instant = false;

export default function CreateAccountPage() {
  return <AccountsView section="create" />;
}

import type { Metadata } from "next";
import { SettingsView } from "@/components/views/settings-view";

export const metadata: Metadata = { title: "Branding" };
export const instant = false;

export default function SettingsPage() {
  return <SettingsView />;
}

import type { Metadata } from "next";
import { SessionsView } from "@/components/views/sessions-view";

export const metadata: Metadata = { title: "Sessions" };
export const instant = false;

export default function SessionsPage() {
  return <SessionsView />;
}

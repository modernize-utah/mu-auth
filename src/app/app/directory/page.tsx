import type { Metadata } from "next";
import { DirectoryView } from "@/components/views/directory-view";

export const metadata: Metadata = { title: "Directory" };
export const instant = false;

export default function DirectoryPage() {
  return <DirectoryView />;
}

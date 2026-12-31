import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProfileView } from "@/components/views/profile-view";
import { isProfileSection } from "@/lib/app-sections";

export const metadata: Metadata = { title: "Profile" };
export const instant = false;

export default async function ProfileSectionPage({ params, searchParams }: { params: Promise<{ section: string }>; searchParams: Promise<{ error?: string | string[] }> }) {
  const { section } = await params;
  if (!isProfileSection(section)) {
    notFound();
  }
  const { error } = await searchParams;
  return <ProfileView section={section} error={typeof error === "string" ? error : null} />;
}

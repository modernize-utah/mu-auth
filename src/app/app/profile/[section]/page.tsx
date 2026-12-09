import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProfileView } from "@/components/views/profile-view";
import { isProfileSection } from "@/lib/app-sections";

export const metadata: Metadata = { title: "Profile" };
export const instant = false;

export default async function ProfileSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!isProfileSection(section)) {
    notFound();
  }
  return <ProfileView section={section} />;
}

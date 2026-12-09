import { redirect } from "next/navigation";

export const instant = false;

export default function ProfileIndexPage() {
  redirect("/app/profile/identity");
}

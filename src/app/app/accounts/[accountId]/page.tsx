import { redirect } from "next/navigation";

export const instant = false;

export default async function AccountIndexPage({ params }: { params: Promise<{ accountId: string }> }) {
  const { accountId } = await params;
  redirect(`/app/accounts/${accountId}/application`);
}

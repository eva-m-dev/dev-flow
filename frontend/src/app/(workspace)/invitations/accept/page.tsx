import { AcceptInvitation } from "@/features/collaboration/accept-invitation";

export default async function InvitationPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return <AcceptInvitation token={token ?? ""} />;
}

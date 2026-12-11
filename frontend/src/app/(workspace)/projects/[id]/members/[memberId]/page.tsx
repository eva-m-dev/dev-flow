import { MemberProfileView } from "@/features/collaboration/member-profile-view";

export default async function MemberPage({ params }: { params: Promise<{ id: string; memberId: string }> }) {
  const { id, memberId } = await params;
  return <MemberProfileView key={`${id}:${memberId}`} projectId={id} memberId={memberId} />;
}

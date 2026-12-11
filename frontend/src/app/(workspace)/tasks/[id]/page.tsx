import { TaskDetailView } from "@/features/tasks/task-detail-view";

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TaskDetailView key={id} id={id} />;
}

import type { Task, TaskBoardQuery } from "@/types/resources";

export function matchesBoardQuery(task: Task, query: TaskBoardQuery) {
  const search = query.q?.toLowerCase();
  return (!query.projectId || task.projectId === query.projectId)
    && (!query.status || task.status === query.status)
    && (!query.priority || task.priority === query.priority)
    && (!query.assigneeId || (query.assigneeId === "unassigned" ? task.assigneeId === null : task.assigneeId === query.assigneeId))
    && (!search || task.title.toLowerCase().includes(search) || task.description.toLowerCase().includes(search))
    && (!query.overdue || (task.status !== "DONE" && task.deadline !== null && new Date(task.deadline).getTime() < Date.now()));
}

export function applyBoardTask(tasks: Task[], task: Task, query: TaskBoardQuery) {
  const index = tasks.findIndex((item) => item.id === task.id);
  if (matchesBoardQuery(task, query)) {
    if (index === -1) tasks.push(task);
    else tasks[index] = task;
  } else if (index !== -1) tasks.splice(index, 1);
}

import type { KeyboardCoordinateGetter } from "@dnd-kit/core";
import { TASK_STATUSES, type TaskStatus } from "@/types/resources";
import { displayLabel, taskStatusSchema } from "@/lib/resource-validation";

export const boardKeyboardCoordinates: KeyboardCoordinateGetter = (event, args) => {
  const active = taskStatusSchema.safeParse(args.context.active?.data.current?.status);
  if (!active.success) return;
  const direction = event.code === "ArrowRight" ? 1 : event.code === "ArrowLeft" ? -1 : 0;
  const targetStatus = direction
    ? TASK_STATUSES[TASK_STATUSES.indexOf(active.data) + direction]
    : active.data;
  return columnCoordinates(targetStatus, args);
};

function columnCoordinates(status: TaskStatus | undefined, { context }: Parameters<KeyboardCoordinateGetter>[1]) {
  const collisionRect = context.collisionRect;
  if (!status || !collisionRect) return;
  const target = context.droppableContainers.get(`column-${status}`);
  const rect = target && (context.droppableRects.get(target.id) ?? target.rect.current ?? target.node.current?.getBoundingClientRect());
  if (!rect || target.disabled) return;
  return { x: rect.left + (rect.width - collisionRect.width) / 2, y: rect.top + Math.min(64, rect.height / 4) };
}

export function keyboardColumnCoordinates(status: TaskStatus | null, args: Parameters<KeyboardCoordinateGetter>[1]) {
  return columnCoordinates(status ?? undefined, args);
}

export function announceKeyboardColumn(status: TaskStatus) {
  return `Selected ${displayLabel(status)}. Press Space to drop or Escape to cancel.`;
}

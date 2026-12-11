"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, pointerWithin, rectIntersection,
  useDroppable, useSensor, useSensors, type Announcements, type CollisionDetection, type DragEndEvent,
} from "@dnd-kit/core";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ResourceError, ResourceLoading } from "@/components/resources/resource-states";
import { useBoardTasksQuery } from "@/services/api";
import { displayLabel, taskStatusSchema } from "@/lib/resource-validation";
import { cn } from "@/lib/utils";
import { TASK_STATUSES, type Task, type TaskBoardQuery, type TaskStatus } from "@/types/resources";
import { KanbanCard, KanbanCardContent } from "./kanban-card";
import { announceKeyboardColumn, boardKeyboardCoordinates, keyboardColumnCoordinates } from "./keyboard-coordinates";

const columnCollision: CollisionDetection = (args) => {
  return args.pointerCoordinates ? pointerWithin(args) : rectIntersection(args);
};

function KanbanColumn({ status, tasks, disabled, now, keyboardTarget, onCreate, onEdit, onMove }: {
  status: TaskStatus; tasks: Task[]; disabled: boolean; onCreate: (status: TaskStatus) => void;
  onEdit: (task: Task) => void; onMove: (task: Task, status: TaskStatus) => Promise<void>;
  now: number;
  keyboardTarget: TaskStatus | null;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `column-${status}`, data: { status }, disabled });
  const label = displayLabel(status);
  return <section ref={setNodeRef} aria-label={`${label} column`}
    className={cn("flex w-64 shrink-0 flex-col rounded-xl border bg-muted/25 p-3 transition-colors", (isOver || keyboardTarget === status) && "border-ring bg-accent")}>
    <header className="mb-3 flex items-center gap-2">
      <span aria-hidden="true" className={cn("size-2 rounded-full border", status === "DONE" ? "border-foreground bg-foreground" : status === "IN_PROGRESS" ? "border-foreground bg-foreground/40" : "border-muted-foreground")} />
      <h3 className="flex-1 text-xs font-semibold">{label}</h3>
      {keyboardTarget === status && <span className="sr-only">Keyboard move target</span>}
      <span aria-label={`${tasks.length} tasks in ${label}`} className="rounded bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">{tasks.length}</span>
      <Button variant="ghost" size="icon" className="size-6" disabled={disabled} onClick={() => onCreate(status)} aria-label={`Add task to ${label}`}><Plus aria-hidden="true" className="size-3.5" /></Button>
    </header>
    <div className="min-h-64 space-y-3 overflow-y-auto pb-1 [scrollbar-width:thin] max-h-[65dvh]">
      {tasks.map((task) => <KanbanCard key={task.id} task={task} now={now} disabled={disabled} onEdit={onEdit} onMove={onMove} />)}
      {tasks.length === 0 && <div className={cn("flex min-h-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-3 text-center", isOver && "border-ring")}>
        <p className="text-xs text-muted-foreground">{isOver ? "Drop task here" : "No matching tasks"}</p>
        <Button variant="ghost" size="sm" className="h-7 text-xs" disabled={disabled} onClick={() => onCreate(status)}>Add task</Button>
      </div>}
    </div>
  </section>;
}

export function KanbanBoard({ query, moving, error: moveError, editing, onCreate, onEdit, onMove }: {
  query: TaskBoardQuery; moving: boolean; error?: string; editing: boolean;
  onCreate: (status: TaskStatus) => void; onEdit: (task: Task) => void;
  onMove: (task: Task, status: TaskStatus) => Promise<void>;
}) {
  const { currentData: tasks, error, isFetching, refetch } = useBoardTasksQuery(query);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);
  const [keyboardTarget, setKeyboardTarget] = useState<TaskStatus | null>(null);
  const keyboardTargetRef = useRef<TaskStatus | null>(null);
  const keyboardDrag = useRef(false);
  const originalStatus = useRef<TaskStatus | null>(null);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const coordinateGetter = useCallback((event: Parameters<typeof boardKeyboardCoordinates>[0], args: Parameters<typeof boardKeyboardCoordinates>[1]) => {
    if (event.code === "ArrowLeft" || event.code === "ArrowRight") {
      return keyboardColumnCoordinates(keyboardTargetRef.current, args) ?? boardKeyboardCoordinates(event, args);
    }
    return keyboardColumnCoordinates(keyboardTargetRef.current, args) ?? boardKeyboardCoordinates(event, args);
  }, []);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter, scrollBehavior: "auto" }),
  );
  useEffect(() => {
    if (!activeId || !keyboardDrag.current) return;
    function chooseColumn(event: KeyboardEvent) {
      if (event.code !== "ArrowLeft" && event.code !== "ArrowRight") return;
      const current = keyboardTargetRef.current ?? originalStatus.current;
      if (!current) return;
      const direction = event.code === "ArrowRight" ? 1 : -1;
      const next = TASK_STATUSES[TASK_STATUSES.indexOf(current) + direction];
      if (!next) return;
      event.preventDefault();
      keyboardTargetRef.current = next;
      setKeyboardTarget(next);
    }
    document.addEventListener("keydown", chooseColumn, true);
    return () => document.removeEventListener("keydown", chooseColumn, true);
  }, [activeId]);
  const active = tasks?.find((task) => task.id === activeId);
  const disabled = moving || editing || isFetching;
  function endDrag({ active, over }: DragEndEvent) {
    setActiveId(null);
    const keyboardStatus = keyboardDrag.current ? keyboardTargetRef.current : null;
    keyboardDrag.current = false;
    keyboardTargetRef.current = null;
    originalStatus.current = null;
    setKeyboardTarget(null);
    const task = tasks?.find((item) => item.id === active.id);
    const status = taskStatusSchema.safeParse(keyboardStatus ?? over?.data.current?.status);
    if (task && status.success && task.status !== status.data) void onMove(task, status.data);
  }
  function startDrag(activeId: string, activatorEvent: Event) {
    setActiveId(activeId);
    const task = tasks?.find((item) => item.id === activeId);
    const isKeyboard = activatorEvent instanceof KeyboardEvent;
    keyboardDrag.current = isKeyboard;
    originalStatus.current = task?.status ?? null;
    keyboardTargetRef.current = isKeyboard ? task?.status ?? null : null;
    setKeyboardTarget(isKeyboard ? task?.status ?? null : null);
  }
  function cancelDrag() {
    setActiveId(null);
    keyboardDrag.current = false;
    keyboardTargetRef.current = null;
    originalStatus.current = null;
    setKeyboardTarget(null);
  }
  const announcements: Announcements = {
    onDragStart({ active }) { return `Picked up ${tasks?.find((task) => task.id === active.id)?.title}. Use left and right arrows to choose a column.`; },
    onDragOver({ over }) {
      const status = taskStatusSchema.safeParse(over?.data.current?.status);
      return status.success ? `Over ${displayLabel(status.data)}.` : "Outside the board.";
    },
    onDragEnd({ over }) {
      const status = taskStatusSchema.safeParse(over?.data.current?.status);
      return status.success ? `Dropped in ${displayLabel(status.data)}. Saving task status.` : "No change saved.";
    },
    onDragCancel() { return "Drag cancelled. No change saved."; },
  };
  return <div className="min-w-0 space-y-3">
    <p className="text-xs leading-5 text-muted-foreground">Drag the grip to move between columns, or use each card&apos;s status menu. With a keyboard: Space to pick up, Left/Right to move, Space to drop, Escape to cancel.</p>
    {moveError && <p role="alert" className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">{moveError}</p>}
    {moving && <p role="status" className="text-xs text-muted-foreground">Saving task status...</p>}
    {isFetching && tasks && !moving && <p role="status" className="text-xs text-muted-foreground">Refreshing board...</p>}
    {error ? <ResourceError error={error} retry={refetch} title="Unable to load board" /> : !tasks ? <ResourceLoading label="board" /> :
      <DndContext sensors={sensors} collisionDetection={columnCollision}
        accessibility={{ announcements, screenReaderInstructions: { draggable: "Press Space to pick up a task. Use Left and Right to select a column, Space to drop, or Escape to cancel." } }}
        onDragStart={({ active, activatorEvent }) => startDrag(String(active.id), activatorEvent)} onDragCancel={cancelDrag} onDragEnd={endDrag}>
        <div role="region" aria-label="Kanban columns" tabIndex={0} className="flex min-w-0 gap-3 overflow-x-auto rounded-xl pb-4 outline-none focus-visible:ring-2 focus-visible:ring-ring [scrollbar-width:thin]">
          {TASK_STATUSES.map((status) => <KanbanColumn key={status} status={status} tasks={tasks.filter((task) => task.status === status)}
            now={now} keyboardTarget={keyboardTarget} disabled={disabled} onCreate={onCreate} onEdit={onEdit} onMove={onMove} />)}
        </div>
        {keyboardTarget && <p role="status" className="sr-only" aria-live="polite">{announceKeyboardColumn(keyboardTarget)}</p>}
        <DragOverlay dropAnimation={null}>{active && <div aria-hidden="true" className="w-60 rotate-1 rounded-lg border border-ring bg-card p-3 shadow-lg"><p className="break-words text-sm font-medium">{active.title}</p><KanbanCardContent task={active} now={now} /></div>}</DragOverlay>
      </DndContext>}
  </div>;
}

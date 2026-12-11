"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { FormField } from "@/components/auth/form-field";
import { SelectField } from "@/components/resources/resource-fields";
import { ResourceError } from "@/components/resources/resource-states";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiDeadline, displayLabel, localDeadline, taskFormSchema, type TaskFormValues } from "@/lib/resource-validation";
import { useCreateTaskMutation, useProjectOptionsQuery, useProjectQuery, useUpdateTaskMutation } from "@/services/api";
import { errorMessage } from "@/services/auth-api";
import { TASK_PRIORITIES, TASK_STATUSES, type Task, type TaskStatus } from "@/types/resources";

export function TaskEditor({ task, fixedProjectId, initialStatus = "BACKLOG", onClose, onSaved }: {
  task: Task | null; fixedProjectId?: string; initialStatus?: TaskStatus; onClose: () => void; onSaved: (task: Task) => void;
}) {
  const [create] = useCreateTaskMutation();
  const [update] = useUpdateTaskMutation();
  const [error, setError] = useState<string>();
  const form = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: { projectId: task?.projectId ?? fixedProjectId ?? "", title: task?.title ?? "", description: task?.description ?? "", status: task?.status ?? initialStatus, priority: task?.priority ?? "MEDIUM", deadline: localDeadline(task?.deadline), assigneeId: task?.assigneeId ?? "" },
  });
  const projectId = useWatch({ control: form.control, name: "projectId" });
  const options = useProjectOptionsQuery(undefined, { skip: Boolean(task || fixedProjectId) });
  const project = useProjectQuery(projectId, { skip: !projectId });
  const { errors, isSubmitting } = form.formState;
  const submit = form.handleSubmit(async (values) => {
    setError(undefined);
    try {
      const { projectId, ...fields } = values;
      const input = { ...fields, deadline: apiDeadline(values.deadline, task?.deadline), assigneeId: values.assigneeId || null };
      const saved = task ? await update({ id: task.id, input }).unwrap() : await create({ ...input, projectId }).unwrap();
      toast.success(task ? "Task updated." : "Task created.");
      onSaved(saved);
    } catch (failure) { const message = errorMessage(failure); setError(message); toast.error(message); }
  });
  return <Dialog open onOpenChange={(open) => { if (!open && !isSubmitting) onClose(); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl" showCloseButton={!isSubmitting}>
      <DialogHeader><DialogTitle>{task ? "Edit task" : "Create task"}</DialogTitle><DialogDescription>Track work, assign a project member, and set a deadline in your local time zone.</DialogDescription></DialogHeader>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {task || fixedProjectId ? <p className="break-words text-sm text-muted-foreground">Project: {project.currentData?.name ?? task?.project.name ?? "Loading project..."}</p> :
          <SelectField label="Task project" value={projectId} onChange={(event) => { form.setValue("projectId", event.target.value, { shouldValidate: true }); form.setValue("assigneeId", ""); }} disabled={options.isFetching} error={errors.projectId?.message}>
            <option value="">{options.isLoading ? "Loading projects..." : "Choose a project"}</option>
            {options.data?.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
          </SelectField>}
        {options.error && <ResourceError error={options.error} retry={options.refetch} title="Unable to load projects" />}
        {options.isSuccess && options.data.length === 0 && <p className="text-sm text-muted-foreground">Create a project before adding tasks.</p>}
        {project.error && <ResourceError error={project.error} retry={project.refetch} title="Unable to load project members" />}
        <FormField label="Task title" registration={form.register("title")} error={errors.title?.message} autoComplete="off" />
        <div className="space-y-2"><Label htmlFor="task-description">Description</Label><Textarea id="task-description" rows={4} {...form.register("description")} aria-invalid={Boolean(errors.description)} />
          {errors.description && <p role="alert" className="text-xs text-destructive">{errors.description.message}</p>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Task status" {...form.register("status")} error={errors.status?.message}>{TASK_STATUSES.map((status) => <option key={status} value={status}>{displayLabel(status)}</option>)}</SelectField>
          <SelectField label="Task priority" {...form.register("priority")} error={errors.priority?.message}>{TASK_PRIORITIES.map((priority) => <option key={priority} value={priority}>{displayLabel(priority)}</option>)}</SelectField>
          <SelectField label="Task assignee" {...form.register("assigneeId")} disabled={!project.currentData || project.isFetching} error={errors.assigneeId?.message}>
            <option value="">Unassigned</option>{project.currentData?.members.map(({ user }) => <option key={user.id} value={user.id}>{user.name} ({user.email})</option>)}
          </SelectField>
          <FormField label="Task deadline" type="datetime-local" registration={form.register("deadline")} error={errors.deadline?.message} />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
          <Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={isSubmitting || (Boolean(projectId) && (!project.currentData || project.isFetching)) || options.isFetching || Boolean(options.error)} aria-busy={isSubmitting}>{isSubmitting ? "Saving..." : task ? "Save changes" : "Create task"}</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}

"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { FormField } from "@/components/auth/form-field";
import { SelectField } from "@/components/resources/resource-fields";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiDeadline, displayLabel, localDeadline, projectFormSchema, type ProjectFormValues } from "@/lib/resource-validation";
import { useCreateProjectMutation, useUpdateProjectMutation } from "@/services/api";
import { errorMessage } from "@/services/auth-api";
import { PROJECT_STATUSES, type Project, type ProjectDetail } from "@/types/resources";

export function ProjectEditor({ project, onClose, onSaved }: { project: Project | null; onClose: () => void; onSaved: (project: ProjectDetail) => void }) {
  const [create] = useCreateProjectMutation();
  const [update] = useUpdateProjectMutation();
  const [error, setError] = useState<string>();
  const form = useForm<ProjectFormValues>({
    resolver: zodResolver(projectFormSchema),
    defaultValues: { name: project?.name ?? "", description: project?.description ?? "", status: project?.status ?? "PLANNING", deadline: localDeadline(project?.deadline) },
  });
  const { errors, isSubmitting } = form.formState;
  const submit = form.handleSubmit(async (values) => {
    setError(undefined);
    try {
      const input = { ...values, deadline: apiDeadline(values.deadline, project?.deadline) };
      const saved = project ? await update({ id: project.id, input }).unwrap() : await create(input).unwrap();
      toast.success(project ? "Project updated." : "Project created.");
      onSaved(saved);
    } catch (failure) { const message = errorMessage(failure); setError(message); toast.error(message); }
  });
  return <Dialog open onOpenChange={(open) => { if (!open && !isSubmitting) onClose(); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl" showCloseButton={!isSubmitting}>
      <DialogHeader><DialogTitle>{project ? "Edit project" : "Create project"}</DialogTitle><DialogDescription>Organize a real project in your workspace. Deadlines use your local time zone.</DialogDescription></DialogHeader>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <FormField label="Project name" registration={form.register("name")} error={errors.name?.message} autoComplete="off" />
        <div className="space-y-2"><Label htmlFor="project-description">Description</Label><Textarea id="project-description" rows={4} {...form.register("description")} aria-invalid={Boolean(errors.description)} />
          {errors.description && <p role="alert" className="text-xs text-destructive">{errors.description.message}</p>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Project status" {...form.register("status")} error={errors.status?.message}>{PROJECT_STATUSES.map((status) => <option key={status} value={status}>{displayLabel(status)}</option>)}</SelectField>
          <FormField label="Project deadline" type="datetime-local" registration={form.register("deadline")} error={errors.deadline?.message} />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2 border-t pt-4"><Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose}>Cancel</Button><Button type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>{isSubmitting ? "Saving..." : project ? "Save changes" : "Create project"}</Button></div>
      </form>
    </DialogContent>
  </Dialog>;
}

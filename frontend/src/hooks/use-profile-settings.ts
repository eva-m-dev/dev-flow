"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { z } from "zod";
import { profileDetailsUpdated } from "@/features/profile/profile-slice";
import { useUpdateProfileMutation } from "@/services/api";
import { errorMessage } from "@/services/auth-api";
import { useAppDispatch } from "@/store/hooks";
import type { User } from "@/types/auth";

const avatarUrl = z.url({ protocol: /^https$/ }).max(2048).refine((value) => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return !url.username && !url.password;
}, "Avatar URLs must not contain credentials");
const profileSchema = z.object({
  name: z.string().trim().min(2, "Enter at least 2 characters").max(100),
  avatarUrl: z.string().trim().pipe(z.union([z.literal(""), avatarUrl])),
});

export function useProfileSettings(user: User) {
  const dispatch = useAppDispatch();
  const [update] = useUpdateProfileMutation();
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const form = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user.name, avatarUrl: user.avatarUrl ?? "" },
  });
  const submit = form.handleSubmit(async ({ name, avatarUrl }) => {
    setError(undefined);
    setSaved(false);
    try {
      const updated = await update({ name, avatarUrl: avatarUrl || null }).unwrap();
      dispatch(profileDetailsUpdated(updated));
      form.reset({ name: updated.name, avatarUrl: updated.avatarUrl ?? "" });
      setSaved(true);
      toast.success("Profile saved.");
    } catch (failure) {
      setError(errorMessage(failure));
    }
  });
  return { form, submit, error, saved, clearSaved: () => setSaved(false) };
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { changePasswordSchema } from "@/lib/auth-validation";
import { errorMessage } from "@/services/auth-api";
import { useChangePasswordMutation } from "@/services/authentication-api";

export function useChangePassword() {
  const [changePassword] = useChangePasswordMutation();
  const router = useRouter();
  const [error, setError] = useState<string>();
  const form = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmNewPassword: "" },
  });
  const submit = form.handleSubmit(async ({ currentPassword, newPassword }) => {
    setError(undefined);
    try {
      const result = await changePassword({ currentPassword, newPassword }).unwrap();
      form.reset();
      toast.success(result.message);
      router.replace("/login");
      router.refresh();
    } catch (failure) {
      setError(errorMessage(failure));
    }
  });
  return { form, submit, error };
}

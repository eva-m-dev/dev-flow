"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { newPasswordSchema, recoverySchema } from "@/lib/auth-validation";
import { errorMessage } from "@/services/auth-api";
import { useForgotPasswordMutation, useResetPasswordMutation } from "@/services/authentication-api";

export function usePasswordRecovery() {
  const [forgotPassword] = useForgotPasswordMutation();
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();
  const form = useForm({ resolver: zodResolver(recoverySchema), defaultValues: { email: "" } });
  const submit = form.handleSubmit(async ({ email }) => {
    setError(undefined);
    setMessage(undefined);
    try {
      const result = await forgotPassword(email).unwrap();
      setMessage(result.message);
    } catch (failure) {
      const text = errorMessage(failure);
      setError(text);
      toast.error(text);
    }
  });
  return { form, submit, error, message };
}

export function useNewPassword(token: string) {
  const [resetPassword] = useResetPasswordMutation();
  const router = useRouter();
  const [error, setError] = useState<string>();
  const form = useForm({
    resolver: zodResolver(newPasswordSchema), defaultValues: { password: "", confirmPassword: "" },
  });
  const submit = form.handleSubmit(async ({ password }) => {
    setError(undefined);
    try {
      const result = await resetPassword({ token, password }).unwrap();
      toast.success(result.message);
      router.replace("/login");
    } catch (failure) {
      const text = errorMessage(failure);
      setError(text);
      toast.error(text);
    }
  });
  return { form, submit, error };
}

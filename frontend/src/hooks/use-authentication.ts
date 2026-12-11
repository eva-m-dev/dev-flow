"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { authenticationSchema, safeDestination } from "@/lib/auth-validation";
import type { AuthenticationMode, AuthenticationValues } from "@/lib/auth-validation";
import { errorMessage } from "@/services/auth-api";
import { useLoginMutation, useRegisterMutation } from "@/services/authentication-api";

export function useAuthentication(mode: AuthenticationMode, next?: string) {
  const router = useRouter();
  const [login] = useLoginMutation();
  const [register] = useRegisterMutation();
  const [error, setError] = useState<string>();
  const form = useForm<AuthenticationValues>({
    resolver: zodResolver(authenticationSchema(mode)),
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
  });
  const submit = form.handleSubmit(async (values) => {
    setError(undefined);
    try {
      if (mode === "register") {
        await register({ name: values.name, email: values.email, password: values.password }).unwrap();
      } else {
        await login({ email: values.email, password: values.password }).unwrap();
      }
      toast.success(mode === "register" ? "Your workspace is ready." : "Welcome back.");
      router.replace(safeDestination(next));
      router.refresh();
    } catch (failure) {
      const message = errorMessage(failure);
      setError(message);
      toast.error(message);
    }
  });
  return { form, submit, error };
}

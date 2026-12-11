"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { errorMessage } from "@/services/auth-api";
import { useRecoverSessionMutation } from "@/services/authentication-api";
import { safeDestination } from "@/lib/auth-validation";

export function useSessionRecovery(next: string) {
  const router = useRouter();
  const [recoverSession] = useRecoverSessionMutation();
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => { setError(undefined); setAttempt((value) => value + 1); }, []);
  useEffect(() => {
    let active = true;
    void recoverSession().unwrap().then(() => {
      if (!active) return;
      router.replace(safeDestination(next));
      router.refresh();
    }).catch((failure: unknown) => {
      if (!active) return;
      if (typeof failure === "object" && failure !== null && "status" in failure && failure.status === 401) {
        router.replace(`/login?next=${encodeURIComponent(safeDestination(next))}`);
      } else {
        setError(errorMessage(failure));
      }
    });
    return () => { active = false; };
  }, [router, next, attempt, recoverSession]);
  return { error, retry };
}

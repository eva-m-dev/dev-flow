import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { authResponseSchema } from "@/types/auth";

export const getCurrentUser = cache(async () => {
  const store = await cookies();
  const access = store.get("__Host-devflow_access") ?? store.get("devflow_access");
  if (!access) return null;
  const baseUrl = process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
  const response = await fetch(`${baseUrl}/auth/me`, {
    headers: { Cookie: `${access.name}=${encodeURIComponent(access.value)}` },
    cache: "no-store",
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("Unable to verify your session. Please try again.");
  const payload: unknown = await response.json();
  const parsed = authResponseSchema.parse(
    typeof payload === "object" && payload !== null && "data" in payload ? payload.data : undefined,
  );
  return parsed.user;
});

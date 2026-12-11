import { z } from "zod";
import { authResponseSchema, messageResponseSchema } from "@/types/auth";

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string, options?: ErrorOptions) {
    super(message, options);
    this.status = status;
    this.code = code;
  }
}

const errorSchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const baseUrl = "/api";
let csrfToken: string | undefined;
let csrfRequest: Promise<string> | undefined;
let recoveryRequest: Promise<z.infer<typeof authResponseSchema>> | undefined;

async function request<T>(path: string, schema: z.ZodType<T>, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, { ...options, credentials: "include", cache: "no-store" });
  } catch (error) {
    throw new ApiClientError(0, "NETWORK_ERROR", "Unable to reach DevFlow. Check your connection and try again.", { cause: error });
  }
  const payload: unknown = await response.json();
  if (!response.ok) {
    const parsed = errorSchema.safeParse(payload);
    if (!parsed.success) throw new ApiClientError(response.status, "INVALID_RESPONSE", "The server returned an invalid response.");
    throw new ApiClientError(response.status, parsed.data.error.code, parsed.data.error.message);
  }
  const parsed = z.object({ data: schema }).safeParse(payload);
  if (!parsed.success) throw new ApiClientError(502, "INVALID_RESPONSE", "The server returned an invalid response.");
  return parsed.data.data;
}

export async function getCsrfToken() {
  if (csrfToken) return csrfToken;
  csrfRequest ??= request("/auth/csrf", z.object({ token: z.string() })).then((data) => {
    csrfToken = data.token;
    return data.token;
  }).finally(() => { csrfRequest = undefined; });
  return csrfRequest;
}

export function clearCsrfToken() {
  csrfToken = undefined;
}

async function mutation<T>(path: string, schema: z.ZodType<T>, body?: object, retry = true): Promise<T> {
  const token = await getCsrfToken();
  try {
    return await request(path, schema, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch (error) {
    if (retry && error instanceof ApiClientError && error.code === "CSRF_FAILED") {
      csrfToken = undefined;
      return mutation(path, schema, body, false);
    }
    throw error;
  }
}

export const authApi = {
  login: (input: { email: string; password: string }) => mutation("/auth/login", authResponseSchema, input),
  register: (input: { name: string; email: string; password: string }) => mutation("/auth/register", authResponseSchema, input),
  me: () => request("/auth/me", authResponseSchema),
  logout: () => mutation("/auth/logout", messageResponseSchema),
  forgotPassword: (email: string) => mutation("/auth/forgot-password", messageResponseSchema, { email }),
  resetPassword: (token: string, password: string) => mutation("/auth/reset-password", messageResponseSchema, { token, password }),
};

async function recover() {
  try {
    return await authApi.me();
  } catch (error) {
    if (!(error instanceof ApiClientError) || error.status !== 401) throw error;
    return mutation("/auth/refresh", authResponseSchema);
  }
}

export function recoverSession(): Promise<z.infer<typeof authResponseSchema>> {
  // Serialize recovery across tabs and Strict Mode effect re-runs to avoid refresh-token replay.
  const run = async () => {
    if (typeof navigator !== "undefined" && navigator.locks) {
      return await navigator.locks.request("devflow-session-refresh", recover);
    }
    return await recover();
  };
  recoveryRequest ??= run().finally(() => { recoveryRequest = undefined; });
  return recoveryRequest;
}

export function errorMessage(error: unknown) {
  if (error instanceof ApiClientError) return error.message;
  if (typeof error === "object" && error !== null && "data" in error) {
    const parsed = errorSchema.safeParse(error.data);
    if (parsed.success) return parsed.data.error.message;
  }
  if (typeof error === "object" && error !== null && "status" in error && error.status === "FETCH_ERROR") {
    return "Unable to reach DevFlow. Check your connection and try again.";
  }
  console.error("Unexpected API error", error);
  return "Something went wrong. Please try again.";
}

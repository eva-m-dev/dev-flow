import { fetchBaseQuery, type BaseQueryFn, type FetchArgs, type FetchBaseQueryError } from "@reduxjs/toolkit/query/react";
import { ApiClientError, clearCsrfToken, getCsrfToken, recoverSession } from "./auth-api";
import { sessionExpired, sessionEstablished } from "@/store/session-actions";
import type { RootState } from "@/store/store";

export function apiFailure(error: unknown): FetchBaseQueryError {
  if (error instanceof ApiClientError) {
    return { status: error.status, data: { error: { code: error.code, message: error.message } } };
  }
  console.error("Unexpected API transport failure", error);
  return { status: "CUSTOM_ERROR", error: "Unexpected API transport failure", data: { error: { code: "CLIENT_ERROR", message: "Something went wrong. Please try again." } } };
}

function csrfFailure(error: FetchBaseQueryError | undefined) {
  return error?.status === 403 && typeof error.data === "object" && error.data !== null && "error" in error.data
    && typeof error.data.error === "object" && error.data.error !== null
    && "code" in error.data.error && error.data.error.code === "CSRF_FAILED";
}

export const authenticatedBaseQuery: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (args, api, extraOptions) => {
  const previousUserId = (api.getState() as RootState).auth.userId;
  const input = typeof args === "string" ? { url: args } : args;
  const mutation = input.method !== undefined && input.method !== "GET";
  const raw = fetchBaseQuery({
    baseUrl: typeof window === "undefined" ? "/api" : `${window.location.origin}/api`,
    credentials: "include",
    cache: "no-store",
    async prepareHeaders(headers) {
      if (mutation) headers.set("X-CSRF-Token", await getCsrfToken());
      return headers;
    },
  });
  const run = () => raw(input, api, extraOptions);
  try {
    let result = await run();
    if (mutation && csrfFailure(result.error)) {
      clearCsrfToken();
      result = await run();
    }
    if (result.error?.status === 401) {
      try {
        const { user } = await recoverSession();
        if (previousUserId && previousUserId !== user.id) {
          api.dispatch(sessionExpired());
          return { error: { status: 409, data: { error: { code: "SESSION_CHANGED", message: "Your account changed. Sign in again before retrying." } } } };
        }
        api.dispatch(sessionEstablished(user));
      } catch (error) {
        if (error instanceof ApiClientError && error.status === 401) api.dispatch(sessionExpired());
        return { error: apiFailure(error) };
      }
      result = await run();
      if (result.error?.status === 401) api.dispatch(sessionExpired());
    }
    return result;
  } catch (error) {
    return { error: apiFailure(error) };
  }
};

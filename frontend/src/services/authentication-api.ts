import { createApi, fakeBaseQuery } from "@reduxjs/toolkit/query/react";
import type { FetchBaseQueryError } from "@reduxjs/toolkit/query/react";
import { authApi, recoverSession } from "./auth-api";
import { apiFailure, authenticatedBaseQuery } from "./base-query";
import { messageResponseSchema } from "@/types/auth";
import { z } from "zod";
import { sessionCleared, sessionEstablished, sessionExpired } from "@/store/session-actions";

async function run<T>(operation: () => Promise<T>) {
  try { return { data: await operation() }; }
  catch (error) { return { error: apiFailure(error) }; }
}

export const authenticationApi = createApi({
  reducerPath: "authenticationApi",
  baseQuery: fakeBaseQuery<FetchBaseQueryError>(),
  endpoints: (builder) => ({
    login: builder.mutation<Awaited<ReturnType<typeof authApi.login>>, Parameters<typeof authApi.login>[0]>({
      async queryFn(input, { dispatch }) {
        const result = await run(() => authApi.login(input));
        if (result.data) dispatch(sessionEstablished(result.data.user));
        return result;
      },
    }),
    register: builder.mutation<Awaited<ReturnType<typeof authApi.register>>, Parameters<typeof authApi.register>[0]>({
      async queryFn(input, { dispatch }) {
        const result = await run(() => authApi.register(input));
        if (result.data) dispatch(sessionEstablished(result.data.user));
        return result;
      },
    }),
    logout: builder.mutation<Awaited<ReturnType<typeof authApi.logout>>, void>({
      async queryFn(_input, { dispatch }) {
        const result = await run(authApi.logout);
        if (result.data) dispatch(sessionCleared());
        return result;
      },
    }),
    recoverSession: builder.mutation<Awaited<ReturnType<typeof recoverSession>>, void>({
      async queryFn(_input, { dispatch }) {
        const result = await run(recoverSession);
        if (result.data) dispatch(sessionEstablished(result.data.user));
        else if (result.error.status === 401) dispatch(sessionExpired());
        return result;
      },
    }),
    forgotPassword: builder.mutation<{ message: string }, string>({
      queryFn: (email) => run(() => authApi.forgotPassword(email)),
    }),
    resetPassword: builder.mutation<{ message: string }, { token: string; password: string }>({
      async queryFn({ token, password }, { dispatch }) {
        const result = await run(() => authApi.resetPassword(token, password));
        if (result.data) dispatch(sessionCleared());
        return result;
      },
    }),
    changePassword: builder.mutation<{ message: string }, { currentPassword: string; newPassword: string }>({
      async queryFn(input, api, extraOptions) {
        const result = await authenticatedBaseQuery({ url: "/auth/change-password", method: "POST", body: input }, api, extraOptions);
        if (result.error) return { error: result.error };
        api.dispatch(sessionCleared());
        const parsed = z.object({ data: messageResponseSchema }).safeParse(result.data);
        if (!parsed.success) {
          return { error: { status: 502, data: { error: { code: "INVALID_RESPONSE", message: "The server returned an invalid response." } } } };
        }
        return { data: parsed.data.data };
      },
    }),
  }),
});
export const {
  useLoginMutation, useRegisterMutation, useLogoutMutation, useRecoverSessionMutation,
  useForgotPasswordMutation, useResetPasswordMutation, useChangePasswordMutation,
} = authenticationApi;

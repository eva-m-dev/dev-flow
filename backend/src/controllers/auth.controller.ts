import type { RequestHandler } from "express";
import type { AuthService } from "../services/auth.service.ts";
import type { Environment } from "../config/env.ts";
import type { RegisterInput, LoginInput, ResetPasswordInput, ChangePasswordInput } from "../validators/auth.validators.ts";
import { authenticatedUserId } from "./projects.controller.ts";
import {
  clearAuthCookies, cookieNames, readCookie, setAuthCookies, setCsrfCookie,
} from "../utils/auth-cookies.ts";
import { randomToken } from "../utils/tokens.ts";
import { ApiError } from "../utils/api-error.ts";

type BodyHandler<T> = RequestHandler<Record<string, string>, unknown, T>;

export function authController(auth: AuthService, config: Environment) {
  const csrf: RequestHandler = (request, response) => {
    const existing = readCookie(request, cookieNames(config).csrf);
    const token = existing && /^[a-f0-9]{64}$/.test(existing) ? existing : randomToken();
    setCsrfCookie(response, config, token);
    response.json({ data: { token } });
  };
  const register: BodyHandler<RegisterInput> = async (request, response) => {
    const session = await auth.register(request.body);
    setAuthCookies(response, config, session);
    response.status(201).json({ data: { user: session.user } });
  };
  const login: BodyHandler<LoginInput> = async (request, response) => {
    const session = await auth.login(request.body);
    setAuthCookies(response, config, session);
    response.json({ data: { user: session.user } });
  };
  const refresh: RequestHandler = async (request, response) => {
    try {
      const session = await auth.refresh(readCookie(request, cookieNames(config).refresh));
      setAuthCookies(response, config, session);
      response.json({ data: { user: session.user } });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) clearAuthCookies(response, config);
      throw error;
    }
  };
  const logout: RequestHandler = async (request, response) => {
    await auth.logout(readCookie(request, cookieNames(config).refresh));
    clearAuthCookies(response, config);
    response.json({ data: { message: "Signed out successfully." } });
  };
  const me: RequestHandler = (request, response) => {
    if (!request.authUser) throw new ApiError(401, "UNAUTHENTICATED", "Please sign in.");
    response.json({ data: { user: request.authUser } });
  };
  const forgotPassword: BodyHandler<{ email: string }> = async (request, response) => {
    await auth.forgotPassword(request.body.email);
    response.json({ data: { message: "If an account exists with this email, you will receive a password reset link." } });
  };
  const resetPassword: BodyHandler<ResetPasswordInput> = async (request, response) => {
    await auth.resetPassword(request.body);
    clearAuthCookies(response, config);
    response.json({ data: { message: "Password updated. Please sign in with your new password." } });
  };
  const changePassword: BodyHandler<ChangePasswordInput> = async (request, response) => {
    await auth.changePassword(authenticatedUserId(request), request.body);
    clearAuthCookies(response, config);
    response.json({ data: { message: "Password updated. Please sign in with your new password." } });
  };
  return { csrf, register, login, refresh, logout, me, forgotPassword, resetPassword, changePassword };
}

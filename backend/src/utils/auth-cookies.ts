import { parse } from "cookie";
import type { CookieOptions, Request, Response } from "express";
import type { Environment } from "../config/env.ts";
import type { AuthSession } from "../services/auth.service.ts";
import { ACCESS_TOKEN_SECONDS, SESSION_MILLISECONDS } from "./tokens.ts";

export function cookieNames(config: Pick<Environment, "COOKIE_SECURE">) {
  const prefix = config.COOKIE_SECURE ? "__Host-" : "";
  return {
    access: `${prefix}devflow_access`,
    refresh: `${prefix}devflow_refresh`,
    csrf: `${prefix}devflow_csrf`,
  };
}

export function readCookie(request: Request, name: string) {
  return parse(request.headers.cookie ?? "")[name];
}

export function cookieOptions(config: Environment): CookieOptions {
  return { httpOnly: true, secure: config.COOKIE_SECURE, sameSite: config.COOKIE_SAME_SITE, path: "/" };
}

export function setAuthCookies(response: Response, config: Environment, session: AuthSession) {
  const names = cookieNames(config);
  const remaining = Math.max(0, session.expiresAt.getTime() - Date.now());
  response.cookie(names.access, session.accessToken, {
    ...cookieOptions(config), maxAge: Math.min(ACCESS_TOKEN_SECONDS * 1_000, remaining),
  });
  response.cookie(names.refresh, session.refreshToken, { ...cookieOptions(config), maxAge: remaining });
}

export function clearAuthCookies(response: Response, config: Environment) {
  const names = cookieNames(config);
  response.clearCookie(names.access, cookieOptions(config));
  response.clearCookie(names.refresh, cookieOptions(config));
}

export function setCsrfCookie(response: Response, config: Environment, token: string) {
  response.cookie(cookieNames(config).csrf, token, { ...cookieOptions(config), maxAge: SESSION_MILLISECONDS });
}

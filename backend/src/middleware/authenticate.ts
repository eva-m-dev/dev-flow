import type { RequestHandler } from "express";
import type { AuthService } from "../services/auth.service.ts";
import type { Environment } from "../config/env.ts";
import { cookieNames, readCookie } from "../utils/auth-cookies.ts";

export function authenticate(auth: AuthService, config: Environment): RequestHandler {
  return async (request, _response, next) => {
    request.authUser = await auth.authenticate(readCookie(request, cookieNames(config).access));
    next();
  };
}

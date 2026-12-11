import { timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";
import type { Environment } from "../config/env.ts";
import { cookieNames, readCookie } from "../utils/auth-cookies.ts";
import { ApiError } from "../utils/api-error.ts";

export function requireCsrf(config: Environment): RequestHandler {
  return (request, _response, next) => {
    const origin = request.get("origin");
    const header = request.get("x-csrf-token");
    const cookie = readCookie(request, cookieNames(config).csrf);
    if (!origin || !config.CORS_ORIGINS.includes(origin) || !header || !cookie ||
      !/^[a-f0-9]{64}$/.test(header) || !/^[a-f0-9]{64}$/.test(cookie) ||
      !timingSafeEqual(Buffer.from(header), Buffer.from(cookie))) {
      next(new ApiError(403, "CSRF_FAILED", "Request verification failed. Reload the page and try again."));
      return;
    }
    next();
  };
}

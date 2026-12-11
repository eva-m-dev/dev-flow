import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { ApiError } from "../utils/api-error.ts";
import type { ApiFailure } from "../types/api.ts";
import { Prisma } from "@prisma/client";

export const errorHandler: ErrorRequestHandler = (error: unknown, request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  let status = 500;
  let code = "INTERNAL_ERROR";
  let message = "An unexpected error occurred";

  if (error instanceof ApiError) {
    ({ status, code, message } = error);
  } else if (error instanceof ZodError) {
    status = 400;
    code = "VALIDATION_ERROR";
    message = "Request validation failed";
  } else if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
    status = 404;
    code = "RESOURCE_NOT_FOUND";
    message = "Resource not found";
  } else if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
    status = 409;
    code = "RESOURCE_CONFLICT";
    message = "A related resource changed. Refresh and try again.";
  } else if (error instanceof SyntaxError && "type" in error && error.type === "entity.parse.failed") {
    status = 400;
    code = "INVALID_JSON";
    message = "Request body must be valid JSON";
  } else if (error instanceof Error && "type" in error && error.type === "entity.too.large") {
    status = 413;
    code = "PAYLOAD_TOO_LARGE";
    message = "Request body exceeds the allowed size";
  }

  if (status >= 500) {
    request.log.error({ err: error }, "Request failed");
  } else {
    request.log.warn({ code, status }, "Request rejected");
  }
  response.status(status).json({ error: { code, message } } satisfies ApiFailure);
};

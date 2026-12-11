import type { RequestHandler } from "express";
import type { DatabaseCheck } from "../services/health.service.ts";
import type { ApiFailure, ApiSuccess } from "../types/api.ts";

export const getHealth: RequestHandler = (_request, response) => {
  response.json({
    data: { status: "ok", service: "devflow-api" },
  } satisfies ApiSuccess<{ status: string; service: string }>);
};

export function getReadiness(checkDatabase: DatabaseCheck): RequestHandler {
  return async (request, response) => {
    try {
      await checkDatabase();
      response.json({
        data: { status: "ready", database: "connected" },
      } satisfies ApiSuccess<{ status: string; database: string }>);
    } catch (error) {
      request.log.error({ err: error }, "Database readiness check failed");
      response.status(503).json({
        error: { code: "DATABASE_UNAVAILABLE", message: "Database is unavailable" },
      } satisfies ApiFailure);
    }
  };
}

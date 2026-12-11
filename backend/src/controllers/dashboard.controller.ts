import type { RequestHandler } from "express";
import type { createDashboardService } from "../services/dashboard.service.ts";
import { authenticatedUserId } from "./projects.controller.ts";
import { emptyDashboardQuery, themeSchema } from "../validators/dashboard.validators.ts";

export function dashboardController(service: ReturnType<typeof createDashboardService>) {
  return {
    overview: (async (request, response) => {
      emptyDashboardQuery.parse(request.query);
      response.json({ data: await service.overview(authenticatedUserId(request)) });
    }) satisfies RequestHandler,
    analytics: (async (request, response) => {
      emptyDashboardQuery.parse(request.query);
      response.json({ data: await service.analytics(authenticatedUserId(request)) });
    }) satisfies RequestHandler,
    updateTheme: (async (request, response) => {
      const { theme } = themeSchema.parse(request.body);
      response.json({ data: await service.updateTheme(authenticatedUserId(request), theme) });
    }) satisfies RequestHandler,
  };
}

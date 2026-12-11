import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import type { Environment } from "../config/env.ts";
import type { AuthService } from "../services/auth.service.ts";
import { createDashboardService } from "../services/dashboard.service.ts";
import { dashboardController } from "../controllers/dashboard.controller.ts";
import { authenticate } from "../middleware/authenticate.ts";
import { requireCsrf } from "../middleware/csrf.ts";

export function dashboardRoutes(database: PrismaClient, auth: AuthService, config: Environment) {
  const router = Router();
  const controller = dashboardController(createDashboardService(database));
  router.use((_request, response, next) => { response.set("Cache-Control", "no-store"); next(); });
  router.use(["/dashboard", "/users/me/theme"], authenticate(auth, config));
  router.get("/dashboard/overview", controller.overview);
  router.get("/dashboard/analytics", controller.analytics);
  router.patch("/users/me/theme", requireCsrf(config), controller.updateTheme);
  return router;
}

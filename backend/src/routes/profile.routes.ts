import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import type { Environment } from "../config/env.ts";
import type { AuthService } from "../services/auth.service.ts";
import { authenticate } from "../middleware/authenticate.ts";
import { requireCsrf } from "../middleware/csrf.ts";
import { createProfileService } from "../services/profile.service.ts";
import { profileController } from "../controllers/profile.controller.ts";

export function profileRoutes(database: PrismaClient, auth: AuthService, config: Environment) {
  const router = Router();
  const controller = profileController(createProfileService(database));
  router.use("/users/me", (_request, response, next) => { response.set("Cache-Control", "no-store"); next(); });
  router.patch("/users/me", authenticate(auth, config), requireCsrf(config), controller.update);
  router.get("/users/me/preferences", authenticate(auth, config), controller.getPreferences);
  router.patch("/users/me/preferences", authenticate(auth, config), requireCsrf(config), controller.updatePreferences);
  return router;
}

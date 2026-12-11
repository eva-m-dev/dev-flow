import { Router } from "express";
import { getHealth, getReadiness } from "../controllers/health.controller.ts";
import type { DatabaseCheck } from "../services/health.service.ts";

export function healthRoutes(checkDatabase: DatabaseCheck) {
  const router = Router();
  router.get("/", getHealth);
  router.get("/ready", getReadiness(checkDatabase));
  return router;
}

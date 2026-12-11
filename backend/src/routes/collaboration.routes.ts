import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import type { Environment } from "../config/env.ts";
import type { AuthService } from "../services/auth.service.ts";
import type { InvitationMailService } from "../services/mail.service.ts";
import { createCollaborationService } from "../services/collaboration.service.ts";
import { collaborationController } from "../controllers/collaboration.controller.ts";
import { authenticate } from "../middleware/authenticate.ts";
import { requireCsrf } from "../middleware/csrf.ts";

export function collaborationRoutes(database: PrismaClient, auth: AuthService, config: Environment, mail: InvitationMailService) {
  const router = Router();
  const controller = collaborationController(createCollaborationService(database, mail));
  const csrf = requireCsrf(config);
  router.use((_request, response, next) => { response.set("Cache-Control", "no-store"); next(); });
  router.use(["/projects", "/tasks", "/invitations", "/notifications"], authenticate(auth, config));
  router.post("/projects/:projectId/invitations", csrf, controller.invite);
  router.post("/invitations/accept", csrf, controller.accept);
  router.get("/projects/:projectId/members/:memberId", controller.memberProfile);
  router.patch("/projects/:projectId/members/:memberId", csrf, controller.changeRole);
  router.delete("/projects/:projectId/members/:memberId", csrf, controller.removeMember);
  router.get("/tasks/:taskId/comments", controller.comments);
  router.post("/tasks/:taskId/comments", csrf, controller.addComment);
  router.get("/projects/:projectId/activity", controller.activity);
  router.get("/notifications", controller.notifications);
  router.patch("/notifications/:notificationId/read", csrf, controller.markRead);
  return router;
}

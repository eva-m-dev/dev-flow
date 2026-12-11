import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import type { Environment } from "../config/env.ts";
import type { AuthService } from "../services/auth.service.ts";
import { createProjectsService } from "../services/projects.service.ts";
import { createTasksService } from "../services/tasks.service.ts";
import { projectsController } from "../controllers/projects.controller.ts";
import { tasksController } from "../controllers/tasks.controller.ts";
import { authenticate } from "../middleware/authenticate.ts";
import { requireCsrf } from "../middleware/csrf.ts";

export function resourceRoutes(database: PrismaClient, auth: AuthService, config: Environment) {
  const router = Router();
  const projects = projectsController(createProjectsService(database));
  const tasks = tasksController(createTasksService(database));
  const csrf = requireCsrf(config);
  router.use((_request, response, next) => { response.set("Cache-Control", "no-store"); next(); });
  router.use(["/projects", "/tasks"], authenticate(auth, config));
  router.get("/projects/options", projects.options);
  router.get("/projects", projects.list);
  router.post("/projects", csrf, projects.create);
  router.get("/projects/:projectId", projects.get);
  router.patch("/projects/:projectId", csrf, projects.update);
  router.delete("/projects/:projectId", csrf, projects.delete);
  router.get("/projects/:projectId/tasks", tasks.list);
  router.post("/projects/:projectId/tasks", csrf, tasks.create);
  router.get("/projects/:projectId/tasks/:taskId", tasks.get);
  router.patch("/projects/:projectId/tasks/:taskId", csrf, tasks.update);
  router.delete("/projects/:projectId/tasks/:taskId", csrf, tasks.delete);
  router.get("/tasks", tasks.list);
  router.post("/tasks", csrf, tasks.create);
  router.get("/tasks/board", tasks.board);
  router.get("/tasks/:taskId", tasks.get);
  router.patch("/tasks/:taskId", csrf, tasks.update);
  router.delete("/tasks/:taskId", csrf, tasks.delete);
  return router;
}

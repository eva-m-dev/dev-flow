import type { Request, RequestHandler } from "express";
import type { createProjectsService } from "../services/projects.service.ts";
import { createProjectSchema, projectQuerySchema, resourceId, updateProjectSchema } from "../validators/resource.validators.ts";
import { ApiError } from "../utils/api-error.ts";

export function authenticatedUserId(request: Request) {
  if (!request.authUser) throw new ApiError(401, "UNAUTHENTICATED", "Authentication is required.");
  return request.authUser.id;
}

export function projectsController(service: ReturnType<typeof createProjectsService>) {
  return {
    list: (async (request, response) => {
      response.json(await service.list(authenticatedUserId(request), projectQuerySchema.parse(request.query)));
    }) satisfies RequestHandler,
    options: (async (request, response) => {
      response.json({ data: await service.options(authenticatedUserId(request)) });
    }) satisfies RequestHandler,
    get: (async (request, response) => {
      response.json({ data: await service.get(authenticatedUserId(request), resourceId.parse(request.params.projectId)) });
    }) satisfies RequestHandler,
    create: (async (request, response) => {
      response.status(201).json({ data: await service.create(authenticatedUserId(request), createProjectSchema.parse(request.body)) });
    }) satisfies RequestHandler,
    update: (async (request, response) => {
      response.json({ data: await service.update(authenticatedUserId(request), resourceId.parse(request.params.projectId), updateProjectSchema.parse(request.body)) });
    }) satisfies RequestHandler,
    delete: (async (request, response) => {
      await service.delete(authenticatedUserId(request), resourceId.parse(request.params.projectId));
      response.json({ data: { message: "Project deleted." } });
    }) satisfies RequestHandler,
  };
}

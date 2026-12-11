import type { RequestHandler } from "express";
import type { createTasksService } from "../services/tasks.service.ts";
import { createNestedTaskSchema, createTaskSchema, resourceId, taskBoardQuerySchema, taskQuerySchema, updateTaskSchema } from "../validators/resource.validators.ts";
import { authenticatedUserId } from "./projects.controller.ts";

export function tasksController(service: ReturnType<typeof createTasksService>) {
  return {
    board: (async (request, response) => {
      response.json({ data: await service.board(authenticatedUserId(request), taskBoardQuerySchema.parse(request.query)) });
    }) satisfies RequestHandler,
    list: (async (request, response) => {
      const projectId = request.params.projectId === undefined ? undefined : resourceId.parse(request.params.projectId);
      const query = projectId ? taskQuerySchema.omit({ projectId: true }).parse(request.query) : taskQuerySchema.parse(request.query);
      response.json(await service.list(authenticatedUserId(request), query, projectId));
    }) satisfies RequestHandler,
    get: (async (request, response) => {
      const projectId = request.params.projectId === undefined ? undefined : resourceId.parse(request.params.projectId);
      response.json({ data: await service.get(authenticatedUserId(request), resourceId.parse(request.params.taskId), projectId) });
    }) satisfies RequestHandler,
    create: (async (request, response) => {
      const input = request.params.projectId === undefined ? createTaskSchema.parse(request.body) : {
        ...createNestedTaskSchema.parse(request.body), projectId: resourceId.parse(request.params.projectId),
      };
      response.status(201).json({ data: await service.create(authenticatedUserId(request), input) });
    }) satisfies RequestHandler,
    update: (async (request, response) => {
      const projectId = request.params.projectId === undefined ? undefined : resourceId.parse(request.params.projectId);
      response.json({ data: await service.update(authenticatedUserId(request), resourceId.parse(request.params.taskId), updateTaskSchema.parse(request.body), projectId) });
    }) satisfies RequestHandler,
    delete: (async (request, response) => {
      const projectId = request.params.projectId === undefined ? undefined : resourceId.parse(request.params.projectId);
      await service.delete(authenticatedUserId(request), resourceId.parse(request.params.taskId), projectId);
      response.json({ data: { message: "Task deleted." } });
    }) satisfies RequestHandler,
  };
}

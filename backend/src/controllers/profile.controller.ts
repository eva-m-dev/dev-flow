import type { RequestHandler } from "express";
import type { createProfileService } from "../services/profile.service.ts";
import { authenticatedUserId } from "./projects.controller.ts";
import { notificationPreferencesSchema, profileSchema } from "../validators/profile.validators.ts";

export function profileController(service: ReturnType<typeof createProfileService>) {
  const update: RequestHandler = async (request, response) => {
    response.json({ data: await service.update(authenticatedUserId(request), profileSchema.parse(request.body)) });
  };
  const getPreferences: RequestHandler = async (request, response) => {
    response.json({ data: await service.getPreferences(authenticatedUserId(request)) });
  };
  const updatePreferences: RequestHandler = async (request, response) => {
    const { taskAssignmentNotifications } = notificationPreferencesSchema.parse(request.body);
    response.json({ data: await service.updatePreferences(authenticatedUserId(request), taskAssignmentNotifications) });
  };
  return { update, getPreferences, updatePreferences };
}

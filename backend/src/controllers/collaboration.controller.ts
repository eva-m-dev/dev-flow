import type { RequestHandler } from "express";
import type { createCollaborationService } from "../services/collaboration.service.ts";
import { authenticatedUserId } from "./projects.controller.ts";
import { resourceId } from "../validators/resource.validators.ts";
import { acceptInvitationSchema, collaborationPageQuery, commentSchema, inviteSchema, memberRoleSchema, notificationsQuery } from "../validators/collaboration.validators.ts";

export function collaborationController(service: ReturnType<typeof createCollaborationService>) {
  return {
    invite: (async (req, res) => {
      const input = inviteSchema.parse(req.body);
      res.status(201).json({ data: await service.invite(authenticatedUserId(req), resourceId.parse(req.params.projectId), input.email, input.role) });
    }) satisfies RequestHandler,
    accept: (async (req, res) => {
      res.json({ data: await service.accept(authenticatedUserId(req), acceptInvitationSchema.parse(req.body).token) });
    }) satisfies RequestHandler,
    changeRole: (async (req, res) => {
      res.json({ data: await service.changeRole(authenticatedUserId(req), resourceId.parse(req.params.projectId), resourceId.parse(req.params.memberId), memberRoleSchema.parse(req.body).role) });
    }) satisfies RequestHandler,
    memberProfile: (async (req, res) => {
      res.json({ data: await service.memberProfile(authenticatedUserId(req), resourceId.parse(req.params.projectId), resourceId.parse(req.params.memberId)) });
    }) satisfies RequestHandler,
    removeMember: (async (req, res) => {
      res.json({ data: await service.removeMember(authenticatedUserId(req), resourceId.parse(req.params.projectId), resourceId.parse(req.params.memberId)) });
    }) satisfies RequestHandler,
    comments: (async (req, res) => {
      res.json({ data: await service.comments(authenticatedUserId(req), resourceId.parse(req.params.taskId)) });
    }) satisfies RequestHandler,
    addComment: (async (req, res) => {
      res.status(201).json({ data: await service.addComment(authenticatedUserId(req), resourceId.parse(req.params.taskId), commentSchema.parse(req.body).content) });
    }) satisfies RequestHandler,
    activity: (async (req, res) => {
      const { page, pageSize } = collaborationPageQuery.parse(req.query);
      res.json({ data: await service.activity(authenticatedUserId(req), resourceId.parse(req.params.projectId), page, pageSize) });
    }) satisfies RequestHandler,
    notifications: (async (req, res) => {
      const { page, pageSize, unreadOnly } = notificationsQuery.parse(req.query);
      res.json({ data: await service.notifications(authenticatedUserId(req), page, pageSize, unreadOnly === "true") });
    }) satisfies RequestHandler,
    markRead: (async (req, res) => {
      res.json({ data: await service.markRead(authenticatedUserId(req), resourceId.parse(req.params.notificationId)) });
    }) satisfies RequestHandler,
  };
}

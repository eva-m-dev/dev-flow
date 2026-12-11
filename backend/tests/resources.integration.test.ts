import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { pino } from "pino";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase } from "../src/config/database.ts";
import { createApp } from "../src/app.ts";
import { createAuthService } from "../src/services/auth.service.ts";
import { createDatabaseCheck } from "../src/services/health.service.ts";
import { testConfig } from "./helpers.ts";
import { createCollaborationService } from "../src/services/collaboration.service.ts";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith("_test")) {
  throw new Error("TEST_DATABASE_URL must point to a dedicated database with a name ending in _test");
}
const database = createDatabase(url);
const config = { ...testConfig, DATABASE_URL: url, TRUST_PROXY_HOPS: 1 };
const invitations: { email: string; token: string }[] = [];
const app = createApp({
  config, database, checkDatabase: createDatabaseCheck(database), logger: pino({ level: "silent" }),
  auth: createAuthService(database, config, { async sendPasswordReset() { throw new Error("Not used in resource tests"); } }),
  invitationMail: { async sendInvitation(email, token) { invitations.push({ email, token }); } },
});
const namespace = randomUUID();
const userIds: string[] = [];
const projectIds: string[] = [];
type Account = { id: string; agent: ReturnType<typeof request.agent>; csrf: string };
let owner: Account;
let admin: Account;
let member: Account;
let outsider: Account;
let projectId: string;
let otherProjectId: string;

async function account(name: string): Promise<Account> {
  const agent = request.agent(app).set("X-Forwarded-For", `192.0.2.${userIds.length + 1}`);
  const csrf: string = (await agent.get("/api/auth/csrf")).body.data.token;
  const response = await agent.post("/api/auth/register").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf)
    .send({ name, email: `phase3.${namespace}.${name}@example.test`, password: "integration-password-123" });
  expect(response.status).toBe(201);
  const id: string = response.body.data.user.id;
  userIds.push(id);
  return { id, agent, csrf };
}

function write(account: Account, method: "post" | "patch" | "delete", path: string, body?: object) {
  const operation = account.agent[method](path).set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", account.csrf);
  return body ? operation.send(body) : operation;
}

async function createProject(name: string, creator = owner) {
  const response = await write(creator, "post", "/api/projects", { name });
  expect(response.status).toBe(201);
  const id: string = response.body.data.id;
  projectIds.push(id);
  return id;
}

async function createTask(account = owner, input: object = {}) {
  const response = await write(account, "post", `/api/projects/${projectId}/tasks`, { title: "Implement endpoint", ...input });
  expect(response.status).toBe(201);
  return response;
}

beforeAll(async () => {
  execFileSync(process.execPath, ["../node_modules/prisma/build/index.js", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url }, stdio: "pipe",
  });
  await database.$connect();
  owner = await account("Owner");
  admin = await account("Admin");
  member = await account("Member");
  outsider = await account("Outsider");
});

beforeEach(async () => {
  projectId = await createProject(`Private ${namespace}`);
  otherProjectId = await createProject(`Other ${namespace}`, outsider);
  await database.projectMember.createMany({ data: [
    { projectId, userId: admin.id, role: "ADMIN" },
    { projectId, userId: member.id, role: "MEMBER" },
  ] });
});

afterEach(async () => {
  await database.project.deleteMany({ where: { id: { in: projectIds } } });
  projectIds.length = 0;
  await database.user.updateMany({ where: { id: { in: userIds } }, data: { taskAssignmentNotifications: true } });
});

afterAll(async () => {
  try {
    await database.project.deleteMany({ where: { createdById: { in: userIds } } });
    await database.user.deleteMany({ where: { id: { in: userIds } } });
  } finally {
    await database.$disconnect();
  }
});

describe("authorized PostgreSQL project and task API", () => {
  it("persists assignment notification preferences without affecting invitations or existing notifications", async () => {
    const path = "/api/users/me/preferences";
    expect((await request(app).get(path)).status).toBe(401);
    expect((await request(app).patch(path).send({ taskAssignmentNotifications: false })).status).toBe(401);
    expect((await member.agent.patch(path).send({ taskAssignmentNotifications: false })).status).toBe(403);
    expect((await write(member, "patch", path, { taskAssignmentNotifications: "false" })).status).toBe(400);
    expect((await write(member, "patch", path, { taskAssignmentNotifications: false, userId: owner.id })).status).toBe(400);
    expect((await member.agent.get(path)).body.data).toEqual({ taskAssignmentNotifications: true });
    await createTask(owner, { assigneeId: member.id });
    expect((await write(member, "patch", path, { taskAssignmentNotifications: false })).body.data.taskAssignmentNotifications).toBe(false);
    expect((await member.agent.get(path)).body.data.taskAssignmentNotifications).toBe(false);
    const task = await createTask(owner, { assigneeId: member.id });
    await write(owner, "patch", `/api/tasks/${task.body.data.id}`, { assigneeId: null });
    await write(owner, "patch", `/api/tasks/${task.body.data.id}`, { assigneeId: member.id });
    expect((await member.agent.get("/api/notifications")).body.data.items).toHaveLength(1);
    expect((await outsider.agent.get(path)).body.data.taskAssignmentNotifications).toBe(true);
    expect((await write(member, "patch", path, { taskAssignmentNotifications: true })).status).toBe(200);
    await write(owner, "patch", `/api/tasks/${task.body.data.id}`, { assigneeId: null });
    await write(owner, "patch", `/api/tasks/${task.body.data.id}`, { assigneeId: member.id });
    expect((await member.agent.get("/api/notifications")).body.data.items).toHaveLength(2);

    await write(outsider, "patch", path, { taskAssignmentNotifications: false });
    const email = `phase3.${namespace}.Outsider@example.test`.toLowerCase();
    expect((await write(owner, "post", `/api/projects/${projectId}/invitations`, { email, role: "MEMBER" })).status).toBe(201);
    expect(invitations.at(-1)?.email).toBe(email);
    expect((await outsider.agent.get("/api/notifications")).body.data.items[0].type).toBe("PROJECT_INVITATION");
  });

  it("restricts member profiles to current members of the specified project", async () => {
    const target = await database.projectMember.findUniqueOrThrow({ where: { projectId_userId: { projectId, userId: member.id } } });
    const path = `/api/projects/${projectId}/members/${target.id}`;
    expect((await request(app).get(path)).status).toBe(401);
    const result = await admin.agent.get(path);
    expect(result.status).toBe(200);
    expect(result.body.data).toMatchObject({ id: target.id, role: "MEMBER", user: { id: member.id, name: "Member" } });
    expect(Object.keys(result.body.data.user).sort()).toEqual(["avatarUrl", "email", "id", "name"]);
    expect((await outsider.agent.get(path)).status).toBe(404);
    expect((await owner.agent.get(`/api/projects/${otherProjectId}/members/${target.id}`)).status).toBe(404);
    expect((await owner.agent.get(`/api/projects/${projectId}/members/missing`)).status).toBe(404);
    expect((await write(owner, "delete", path)).status).toBe(200);
    expect((await owner.agent.get(path)).status).toBe(404);
    expect((await member.agent.get(path)).status).toBe(404);
  });

  it("filters unread notifications before pagination and preserves the global unread count", async () => {
    await createTask(owner, { assigneeId: member.id, title: "First" });
    await createTask(owner, { assigneeId: member.id, title: "Second" });
    await createTask(owner, { assigneeId: member.id, title: "Third" });
    const all = (await member.agent.get("/api/notifications")).body.data;
    await write(member, "patch", `/api/notifications/${all.items[0].id}/read`);
    const first = (await member.agent.get("/api/notifications").query({ unreadOnly: true, pageSize: 1, page: 1 })).body.data;
    const second = (await member.agent.get("/api/notifications").query({ unreadOnly: true, pageSize: 1, page: 2 })).body.data;
    expect(first.unreadCount).toBe(2);
    expect(first.meta).toMatchObject({ total: 2, totalPages: 2 });
    expect(first.items).toHaveLength(1);
    expect(second.items).toHaveLength(1);
    expect(first.items[0].id).not.toBe(second.items[0].id);
    expect(first.items[0].readAt).toBeNull();
    expect(second.items[0].readAt).toBeNull();
    expect((await member.agent.get("/api/notifications").query({ unreadOnly: false })).body.data.meta.total).toBe(3);
    expect((await member.agent.get("/api/notifications").query({ unreadOnly: "yes" })).status).toBe(400);
  });

  it("scopes dashboard totals, deadlines, progress, activity and current completion dates to project membership", async () => {
    const now = Date.now();
    const soon = new Date(now + 2 * 24 * 60 * 60 * 1000).toISOString();
    const late = new Date(now - 24 * 60 * 60 * 1000).toISOString();
    await write(owner, "patch", `/api/projects/${projectId}`, { status: "ACTIVE", deadline: soon });
    const overdue = await createTask(owner, { title: "Overdue work", deadline: late });
    const due = await createTask(owner, { title: "Upcoming work", deadline: soon });
    const done = await createTask(owner, { title: "Finished work", status: "DONE", deadline: late });
    await database.task.create({ data: { title: "Private finished", projectId: otherProjectId, createdById: outsider.id, status: "DONE", completedAt: new Date() } });
    expect((await request(app).get("/api/dashboard/overview")).status).toBe(401);
    expect((await request(app).get("/api/dashboard/analytics")).status).toBe(401);
    expect((await owner.agent.get("/api/dashboard/overview").query({ projectId: otherProjectId })).status).toBe(400);
    const result = await owner.agent.get("/api/dashboard/overview");
    expect(result.status).toBe(200);
    expect(result.body.data.totals).toEqual({ totalProjects: 1, activeProjects: 1, openTasks: 2, completedTasks: 1, overdueTasks: 1 });
    expect(result.body.data.projects).toEqual([expect.objectContaining({ id: projectId, totalTasks: 3, completedTasks: 1 })]);
    expect(result.body.data.upcoming.map((item: { id: string }) => item.id)).toEqual(expect.arrayContaining([projectId, due.body.data.id]));
    expect(result.body.data.upcoming.map((item: { id: string }) => item.id)).not.toContain(overdue.body.data.id);
    expect(result.body.data.activity.every((item: { project: { id: string } }) => item.project.id === projectId)).toBe(true);
    const analytics = await owner.agent.get("/api/dashboard/analytics");
    expect(analytics.body.data).toHaveLength(30);
    expect(analytics.body.data.reduce((sum: number, row: { completed: number }) => sum + row.completed, 0)).toBe(1);
    expect((await write(owner, "patch", `/api/tasks/${done.body.data.id}`, { status: "TODO" })).status).toBe(200);
    const reopened = await owner.agent.get("/api/dashboard/analytics");
    expect(reopened.body.data.reduce((sum: number, row: { completed: number }) => sum + row.completed, 0)).toBe(0);
    const utc = new Date();
    const today = Date.UTC(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate());
    const firstDay = today - 29 * 24 * 60 * 60 * 1000;
    await database.task.createMany({ data: [firstDay, firstDay - 1, today + 24 * 60 * 60 * 1000].map((time, index) => ({
      projectId, createdById: owner.id, title: `Boundary ${index}`, status: "DONE" as const, completedAt: new Date(time),
    })) });
    const boundaries = (await owner.agent.get("/api/dashboard/analytics")).body.data;
    expect(boundaries[0].completed).toBe(1);
    expect(boundaries.reduce((sum: number, row: { completed: number }) => sum + row.completed, 0)).toBe(1);
    const privateOverview = await outsider.agent.get("/api/dashboard/overview");
    expect(privateOverview.body.data.totals).toMatchObject({ totalProjects: 1, completedTasks: 1, openTasks: 0 });
  });

  it("updates only the authenticated user's theme and rejects invalid or unprotected writes", async () => {
    expect((await request(app).patch("/api/users/me/theme").send({ theme: "DARK" })).status).toBe(401);
    expect((await owner.agent.patch("/api/users/me/theme").send({ theme: "DARK" })).status).toBe(403);
    expect((await write(owner, "patch", "/api/users/me/theme", { theme: "DARK", id: outsider.id })).status).toBe(400);
    expect((await write(owner, "patch", "/api/users/me/theme", { theme: "BLUE" })).status).toBe(400);
    expect((await write(owner, "patch", "/api/users/me/theme", { theme: "DARK" })).body.data.theme).toBe("DARK");
    expect((await owner.agent.get("/api/auth/me")).body.data.user.theme).toBe("DARK");
    expect((await outsider.agent.get("/api/auth/me")).body.data.user.theme).toBe("SYSTEM");
    expect((await write(owner, "patch", "/api/users/me/theme", { theme: "SYSTEM" })).status).toBe(200);
  });

  it("enforces invitation roles, email ownership, expiry, and one-time acceptance", async () => {
    const email = `phase3.${namespace}.Outsider@example.test`.toLowerCase();
    expect((await write(member, "post", `/api/projects/${projectId}/invitations`, { email, role: "MEMBER" })).status).toBe(403);
    expect((await write(admin, "post", `/api/projects/${projectId}/invitations`, { email, role: "ADMIN" })).status).toBe(403);
    expect((await write(admin, "post", `/api/projects/${projectId}/invitations`, { email, role: "MEMBER" })).status).toBe(201);
    const token = invitations.at(-1)?.token;
    expect(token).toBeDefined();
    const stored = await database.invitation.findUniqueOrThrow({ where: { projectId_email: { projectId, email } } });
    expect(stored.tokenHash).not.toBe(token);
    expect((await write(member, "post", "/api/invitations/accept", { token })).status).toBe(400);
    await database.invitation.update({ where: { id: stored.id }, data: { expiresAt: new Date("2020-01-01") } });
    expect((await write(outsider, "post", "/api/invitations/accept", { token })).status).toBe(400);
    await database.invitation.update({ where: { id: stored.id }, data: { expiresAt: new Date(Date.now() + 60_000) } });
    expect((await write(outsider, "post", "/api/invitations/accept", { token })).status).toBe(200);
    expect((await write(outsider, "post", "/api/invitations/accept", { token })).status).toBe(400);
    expect((await database.projectMember.findUniqueOrThrow({ where: { projectId_userId: { projectId, userId: outsider.id } } })).role).toBe("MEMBER");
    const notices = await outsider.agent.get("/api/notifications");
    expect(notices.body.data.items.some((item: { type: string }) => item.type === "PROJECT_INVITATION")).toBe(true);
    expect(notices.body.data.unreadCount).toBe(0);
    const secondEmail = `missing.${namespace}@example.test`;
    expect((await write(owner, "post", `/api/projects/${projectId}/invitations`, { email: secondEmail, role: "ADMIN" })).status).toBe(201);
  });

  it("revokes an invitation and reports mail delivery failure", async () => {
    const email = `undelivered.${namespace}@example.test`;
    const service = createCollaborationService(database, { async sendInvitation() { throw new Error("SMTP unavailable"); } });
    await expect(service.invite(owner.id, projectId, email, "MEMBER")).rejects.toThrow("SMTP unavailable");
    const invitation = await database.invitation.findUniqueOrThrow({ where: { projectId_email: { projectId, email } } });
    expect(invitation.status).toBe("REVOKED");
  });

  it("protects membership management, clears assignments on removal, and prevents owner demotion", async () => {
    const memberships = await database.projectMember.findMany({ where: { projectId } });
    const memberId = memberships.find((entry) => entry.userId === member.id)?.id;
    const adminId = memberships.find((entry) => entry.userId === admin.id)?.id;
    const ownerId = memberships.find((entry) => entry.userId === owner.id)?.id;
    const taskId: string = (await createTask(owner, { assigneeId: member.id })).body.data.id;
    expect((await write(admin, "patch", `/api/projects/${projectId}/members/${memberId}`, { role: "ADMIN" })).status).toBe(403);
    expect((await write(admin, "delete", `/api/projects/${projectId}/members/${adminId}`)).status).toBe(403);
    expect((await write(owner, "patch", `/api/projects/${projectId}/members/${ownerId}`, { role: "MEMBER" })).status).toBe(403);
    expect((await write(owner, "patch", `/api/projects/${projectId}/members/${memberId}`, { role: "ADMIN" })).status).toBe(200);
    expect((await write(owner, "patch", `/api/projects/${projectId}/members/${memberId}`, { role: "MEMBER" })).status).toBe(200);
    expect((await write(admin, "delete", `/api/projects/${projectId}/members/${memberId}`)).status).toBe(200);
    expect((await database.task.findUniqueOrThrow({ where: { id: taskId } })).assigneeId).toBeNull();
    expect((await member.agent.get(`/api/projects/${projectId}`)).status).toBe(404);
  });

  it("does not leave a removed member assigned when removal races with task assignment", async () => {
    const taskId: string = (await createTask()).body.data.id;
    for (let attempt = 0; attempt < 4; attempt++) {
      const membership = await database.projectMember.findUniqueOrThrow({ where: { projectId_userId: { projectId, userId: member.id } } });
      const [assignment, removal] = await Promise.all([
        write(owner, "patch", `/api/tasks/${taskId}`, { assigneeId: member.id }),
        write(admin, "delete", `/api/projects/${projectId}/members/${membership.id}`),
      ]);
      expect([200, 400]).toContain(assignment.status);
      expect(removal.status).toBe(200);
      expect((await database.task.findUniqueOrThrow({ where: { id: taskId } })).assigneeId).toBeNull();
      if (attempt < 3) await database.projectMember.create({ data: { projectId, userId: member.id, role: "MEMBER" } });
    }
  });

  it("persists assignment notifications, comments and scoped activity, with private read authorization", async () => {
    const taskId: string = (await createTask(owner, { assigneeId: member.id })).body.data.id;
    const notices = await member.agent.get("/api/notifications");
    expect(notices.body.data.unreadCount).toBe(1);
    const notificationId: string = notices.body.data.items[0].id;
    expect((await write(outsider, "patch", `/api/notifications/${notificationId}/read`)).status).toBe(404);
    expect((await write(member, "patch", `/api/notifications/${notificationId}/read`)).status).toBe(200);
    expect((await member.agent.get("/api/notifications")).body.data.unreadCount).toBe(0);
    expect((await write(outsider, "post", `/api/tasks/${taskId}/comments`, { content: "private" })).status).toBe(404);
    expect((await write(member, "post", `/api/tasks/${taskId}/comments`, { content: "  Helpful note  " })).status).toBe(201);
    expect((await owner.agent.get(`/api/tasks/${taskId}/comments`)).body.data[0].content).toBe("Helpful note");
    expect((await outsider.agent.get(`/api/tasks/${taskId}/comments`)).status).toBe(404);
    expect((await outsider.agent.get(`/api/projects/${projectId}/activity`)).status).toBe(404);
    const actions = (await owner.agent.get(`/api/projects/${projectId}/activity`)).body.data.items.map((item: { action: string }) => item.action);
    expect(actions).toContain("TASK_CREATED");
    expect(actions).toContain("TASK_COMMENTED");
    expect((await member.agent.get("/api/notifications").query({ page: 0 })).status).toBe(400);
    expect((await owner.agent.get(`/api/projects/${projectId}/activity`).query({ pageSize: 1 })).body.data.meta.totalPages).toBeGreaterThan(1);
    expect((await member.agent.post(`/api/tasks/${taskId}/comments`).send({ content: "No CSRF" })).status).toBe(403);
    expect((await request(app).get(`/api/tasks/${taskId}/comments`)).status).toBe(401);
  });

  it("returns a complete authorized board beyond the page-size limit and persists member status moves", async () => {
    await database.task.createMany({ data: Array.from({ length: 101 }, (_, index) => ({
      projectId, createdById: owner.id, title: `Board item ${String(index).padStart(3, "0")}`,
      status: index % 2 === 0 ? "TODO" as const : "BACKLOG" as const, priority: "HIGH" as const,
      assigneeId: member.id, deadline: new Date("2020-01-01"),
    })) });
    await database.task.create({ data: { projectId: otherProjectId, createdById: outsider.id, title: "Private outsider task" } });
    expect((await request(app).get("/api/tasks/board")).status).toBe(401);
    const board = await member.agent.get("/api/tasks/board").query({ projectId, sortBy: "title", sortOrder: "asc" });
    expect(board.status).toBe(200);
    expect(board.body.data).toHaveLength(101);
    expect(board.body.data[0].title).toBe("Board item 000");
    expect((await owner.agent.get("/api/tasks/board")).body.data).toHaveLength(101);
    expect((await outsider.agent.get("/api/tasks/board")).body.data).toHaveLength(1);
    expect((await outsider.agent.get("/api/tasks/board").query({ projectId })).status).toBe(404);
    expect((await owner.agent.get("/api/tasks/board").query({ projectId: "missing-project" })).status).toBe(404);
    for (const query of [{ pageSize: 100 }, { page: 1 }, { status: "INVALID" }]) {
      expect((await owner.agent.get("/api/tasks/board").query(query)).status).toBe(400);
    }
    const filters = { projectId, q: "BOARD ITEM", status: "TODO", priority: "HIGH", assigneeId: member.id, overdue: true };
    expect((await admin.agent.get("/api/tasks/board").query(filters)).body.data).toHaveLength(51);
    const taskId: string = board.body.data[0].id;
    expect((await write(member, "patch", `/api/tasks/${taskId}`, { status: "DONE" })).status).toBe(200);
    expect((await member.agent.get("/api/tasks/board").query({ projectId, status: "DONE" })).body.data.map((task: { id: string }) => task.id)).toEqual([taskId]);
    expect((await database.task.findUniqueOrThrow({ where: { id: taskId } })).completedAt).toBeInstanceOf(Date);
    expect((await member.agent.get("/api/tasks/board").query({ projectId, overdue: true })).body.data).toHaveLength(100);
    expect((await write(member, "patch", `/api/tasks/${taskId}`, { status: "BACKLOG" })).body.data.completedAt).toBeNull();
  });

  it("requires authentication on every collection, detail, options and nested endpoint", async () => {
    const taskId: string = (await createTask()).body.data.id;
    const paths = ["/api/projects", "/api/projects/options", `/api/projects/${projectId}`, "/api/tasks",
      `/api/tasks/${taskId}`, `/api/projects/${projectId}/tasks`, `/api/projects/${projectId}/tasks/${taskId}`];
    for (const path of paths) {
      expect((await request(app).get(path)).status).toBe(401);
      expect((await request(app).post(path).send({})).status).toBe(401);
      expect((await request(app).patch(path).send({})).status).toBe(401);
      expect((await request(app).delete(path)).status).toBe(401);
    }
  });

  it("creates an owner atomically, returns safe member profiles, and conceals private projects and tasks", async () => {
    const project = await owner.agent.get(`/api/projects/${projectId}`);
    expect(project.body.data.currentRole).toBe("OWNER");
    expect(project.body.data.members).toHaveLength(3);
    expect(project.body.data.members[0].user).not.toHaveProperty("passwordHash");
    const taskId: string = (await createTask()).body.data.id;
    const listed = await outsider.agent.get("/api/projects");
    expect(listed.body.data.map((item: { id: string }) => item.id)).toEqual([otherProjectId]);
    expect((await outsider.agent.get("/api/tasks")).body.data).toEqual([]);
    expect((await outsider.agent.get("/api/projects/options")).body.data.map((item: { id: string }) => item.id)).toEqual([otherProjectId]);
    for (const path of [`/api/projects/${projectId}`, `/api/tasks/${taskId}`, `/api/projects/${projectId}/tasks`, `/api/projects/${projectId}/tasks/${taskId}`]) {
      expect((await outsider.agent.get(path)).status).toBe(404);
      expect((await write(outsider, "delete", path)).status).toBe(404);
    }
    expect((await write(outsider, "patch", `/api/projects/${projectId}`, { name: "Stolen" })).status).toBe(404);
    expect((await write(outsider, "post", "/api/tasks", { projectId, title: "Unauthorized" })).status).toBe(404);
    expect((await write(outsider, "post", `/api/projects/${projectId}/tasks`, { title: "Unauthorized" })).status).toBe(404);
    expect((await write(outsider, "patch", `/api/tasks/${taskId}`, { title: "Stolen" })).status).toBe(404);
    expect((await write(outsider, "patch", `/api/projects/${projectId}/tasks/${taskId}`, { title: "Stolen" })).status).toBe(404);
    expect((await outsider.agent.get("/api/tasks").query({ projectId })).status).toBe(404);
    expect((await owner.agent.get("/api/projects/missing-project")).status).toBe(404);
    expect((await owner.agent.get("/api/tasks/missing-task")).status).toBe(404);
  });

  it.each(["OWNER", "ADMIN", "MEMBER"] as const)("enforces the %s project role for reads, update, archive, and permanent delete", async (role) => {
    const actor = role === "OWNER" ? owner : role === "ADMIN" ? admin : member;
    expect((await actor.agent.get(`/api/projects/${projectId}`)).body.data.currentRole).toBe(role);
    const allowed = role !== "MEMBER";
    expect((await write(actor, "patch", `/api/projects/${projectId}`, { name: "Updated", deadline: "2030-01-01T12:00:00Z" })).status).toBe(allowed ? 200 : 403);
    expect((await write(actor, "patch", `/api/projects/${projectId}`, { status: "ARCHIVED" })).status).toBe(allowed ? 200 : 403);
    const stored = await database.project.findUniqueOrThrow({ where: { id: projectId } });
    expect(stored.status).toBe(allowed ? "ARCHIVED" : "PLANNING");
    expect((await write(actor, "delete", `/api/projects/${projectId}`)).status).toBe(role === "OWNER" ? 200 : 403);
    expect(await database.project.findUnique({ where: { id: projectId } })).toEqual(role === "OWNER" ? null : expect.objectContaining({ id: projectId }));
  });

  it.each(["OWNER", "ADMIN", "MEMBER"] as const)("allows %s task CRUD through direct and nested routes", async (role) => {
    const actor = role === "OWNER" ? owner : role === "ADMIN" ? admin : member;
    const taskId: string = (await createTask(actor, { assigneeId: member.id })).body.data.id;
    expect((await actor.agent.get(`/api/tasks/${taskId}`)).body.data.assignee.id).toBe(member.id);
    expect((await actor.agent.get(`/api/projects/${projectId}/tasks/${taskId}`)).status).toBe(200);
    expect((await actor.agent.get(`/api/projects/${projectId}/tasks`)).body.meta.total).toBe(1);
    expect((await write(actor, "patch", `/api/tasks/${taskId}`, { title: "Edited directly", priority: "URGENT" })).status).toBe(200);
    expect((await write(actor, "patch", `/api/projects/${projectId}/tasks/${taskId}`, { description: "Edited nested", assigneeId: null })).status).toBe(200);
    expect((await database.task.findUniqueOrThrow({ where: { id: taskId } })).assigneeId).toBeNull();
    expect((await write(actor, "delete", `/api/projects/${projectId}/tasks/${taskId}`)).status).toBe(200);
    const direct = await write(actor, "post", "/api/tasks", { projectId, title: "Directly created" });
    expect(direct.status).toBe(201);
    expect((await write(actor, "delete", `/api/tasks/${direct.body.data.id}`)).status).toBe(200);
    expect(await database.task.count({ where: { projectId } })).toBe(0);
  });

  it("rejects cross-project nested task access, mass assignment, invalid assignees, and invalid queries", async () => {
    const second = await createProject("Another member project");
    const taskId: string = (await createTask()).body.data.id;
    const mismatch = `/api/projects/${second}/tasks/${taskId}`;
    expect((await owner.agent.get(mismatch)).status).toBe(404);
    expect((await write(owner, "patch", mismatch, { title: "Wrong project" })).status).toBe(404);
    expect((await write(owner, "delete", mismatch)).status).toBe(404);
    for (const path of ["/api/tasks", `/api/projects/${projectId}/tasks`]) {
      const body = path === "/api/tasks" ? { projectId, title: "Invalid assignee", assigneeId: outsider.id } : { title: "Invalid assignee", assigneeId: outsider.id };
      expect((await write(member, "post", path, body)).body.error.code).toBe("INVALID_ASSIGNEE");
    }
    expect((await write(member, "patch", `/api/tasks/${taskId}`, { assigneeId: outsider.id })).status).toBe(400);
    expect((await write(member, "patch", `/api/tasks/${taskId}`, { projectId: otherProjectId })).status).toBe(400);
    expect((await write(member, "patch", `/api/tasks/${taskId}`, { completedAt: new Date().toISOString() })).status).toBe(400);
    expect((await write(owner, "patch", `/api/projects/${projectId}`, { createdById: outsider.id })).status).toBe(400);
    expect((await write(owner, "patch", `/api/projects/${projectId}`, {})).status).toBe(400);
    expect((await write(owner, "post", "/api/projects", { name: " " })).status).toBe(400);
    expect((await write(owner, "post", "/api/tasks", { projectId, title: "Bad date", deadline: "tomorrow" })).status).toBe(400);
    expect((await write(owner, "post", `/api/projects/${projectId}/tasks`, { projectId: otherProjectId, title: "Scope override" })).status).toBe(400);
    for (const query of [{ page: 0 }, { pageSize: 101 }, { sortBy: "passwordHash" }, { status: "INVALID" }, { unknown: "field" }]) {
      expect((await owner.agent.get("/api/projects").query(query)).status).toBe(400);
    }
    expect((await owner.agent.get(`/api/projects/${projectId}/tasks`).query({ projectId: otherProjectId })).status).toBe(400);
  });

  it("keeps completion timestamps across done edits, clears them on reopening, and supports nullable field clearing", async () => {
    const taskId: string = (await createTask(member, { status: "DONE", deadline: "2030-01-01T12:00:00Z", assigneeId: owner.id })).body.data.id;
    const initial = await database.task.findUniqueOrThrow({ where: { id: taskId } });
    expect(initial.completedAt).toBeInstanceOf(Date);
    const done = await write(member, "patch", `/api/tasks/${taskId}`, { status: "DONE", title: "Still done" });
    expect(done.body.data.completedAt).toBe(initial.completedAt?.toISOString());
    const reopened = await write(member, "patch", `/api/tasks/${taskId}`, { status: "IN_PROGRESS", deadline: null, assigneeId: null });
    expect(reopened.body.data).toMatchObject({ completedAt: null, deadline: null, assigneeId: null });
    const completed = await write(member, "patch", `/api/tasks/${taskId}`, { status: "DONE" });
    expect(new Date(completed.body.data.completedAt).getTime()).toBeGreaterThan(initial.completedAt?.getTime() ?? Infinity);
    expect((await write(owner, "patch", `/api/projects/${projectId}`, { deadline: null })).body.data.deadline).toBeNull();
  });

  it("paginates, searches, filters, and sorts only accessible resources with stable ties and real totals", async () => {
    await createProject("Alpha searchable", owner);
    await createProject("Beta searchable", owner);
    const first = await owner.agent.get("/api/projects").query({ q: "searchable", sortBy: "name", sortOrder: "asc", pageSize: 1 });
    const second = await owner.agent.get("/api/projects").query({ q: "SEARCHABLE", sortBy: "name", sortOrder: "asc", pageSize: 1, page: 2 });
    expect(first.body.meta).toEqual({ page: 1, pageSize: 1, total: 2, totalPages: 2 });
    expect(first.body.data[0].name).toBe("Alpha searchable");
    expect(second.body.data[0].name).toBe("Beta searchable");
    await write(owner, "patch", `/api/projects/${projectId}`, { status: "ACTIVE" });
    expect((await owner.agent.get("/api/projects").query({ status: "ACTIVE" })).body.meta.total).toBe(1);
    const a = await createTask(member, { title: "Alpha task", status: "TODO", priority: "HIGH", assigneeId: member.id, deadline: "2020-01-01T12:00:00Z" });
    const b = await createTask(member, { title: "Beta task", status: "TODO", priority: "HIGH", assigneeId: member.id });
    await createTask(member, { title: "Completed task", status: "DONE", priority: "HIGH", deadline: "2020-01-01T12:00:00Z" });
    const filters = { projectId, q: "TASK", status: "TODO", priority: "HIGH", assigneeId: member.id, sortBy: "title", sortOrder: "asc", pageSize: 1 };
    const tasks = await owner.agent.get("/api/tasks").query(filters);
    expect(tasks.body.meta.total).toBe(2);
    expect(tasks.body.data[0].id).toBe(a.body.data.id);
    expect((await owner.agent.get("/api/tasks").query({ ...filters, page: 2 })).body.data[0].id).toBe(b.body.data.id);
    expect((await owner.agent.get("/api/tasks").query({ overdue: true })).body.data.map((task: { id: string }) => task.id)).toEqual([a.body.data.id]);
    expect((await owner.agent.get("/api/tasks").query({ assigneeId: "unassigned" })).body.meta.total).toBe(1);
    expect((await owner.agent.get("/api/tasks").query({ page: 10 })).body).toMatchObject({ data: [], meta: { total: 3, totalPages: 1 } });
    await database.task.updateMany({ where: { projectId }, data: { updatedAt: new Date("2030-01-01") } });
    const tied = await owner.agent.get("/api/tasks").query({ projectId, sortBy: "updatedAt", pageSize: 1 });
    const tiedAgain = await owner.agent.get("/api/tasks").query({ projectId, sortBy: "updatedAt", pageSize: 1 });
    expect(tiedAgain.body.data[0].id).toBe(tied.body.data[0].id);
  });

  it("requires CSRF for every mutation and cascades project deletion without changing other projects", async () => {
    const taskId: string = (await createTask(member)).body.data.id;
    await database.taskComment.create({ data: { content: "Delete with task", taskId, authorId: member.id } });
    const mutations = [
      ["post", "/api/projects"], ["patch", `/api/projects/${projectId}`], ["delete", `/api/projects/${projectId}`],
      ["post", "/api/tasks"], ["patch", `/api/tasks/${taskId}`], ["delete", `/api/tasks/${taskId}`],
      ["post", `/api/projects/${projectId}/tasks`], ["patch", `/api/projects/${projectId}/tasks/${taskId}`], ["delete", `/api/projects/${projectId}/tasks/${taskId}`],
    ] as const;
    for (const [method, path] of mutations) {
      expect((await owner.agent[method](path).send({})).status).toBe(403);
    }
    expect((await write(owner, "delete", `/api/projects/${projectId}`)).status).toBe(200);
    expect(await database.task.findUnique({ where: { id: taskId } })).toBeNull();
    expect(await database.taskComment.count({ where: { taskId } })).toBe(0);
    expect(await database.projectMember.count({ where: { projectId } })).toBe(0);
    expect(await database.project.findUnique({ where: { id: otherProjectId } })).not.toBeNull();
  });
});

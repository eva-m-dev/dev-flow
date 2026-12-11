import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { compare } from "bcrypt";
import { pino } from "pino";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase } from "../src/config/database.ts";
import { createApp } from "../src/app.ts";
import { createAuthService } from "../src/services/auth.service.ts";
import { createDatabaseCheck } from "../src/services/health.service.ts";
import { hashToken } from "../src/utils/tokens.ts";
import { ApiError } from "../src/utils/api-error.ts";
import { testConfig } from "./helpers.ts";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith("_test")) {
  throw new Error("TEST_DATABASE_URL must point to a dedicated database with a name ending in _test");
}
const config = { ...testConfig, DATABASE_URL: url };
const database = createDatabase(url);
const namespace = randomUUID();
const emails: string[] = [];
const delivered: { email: string; token: string }[] = [];
const password = "integration-password-123";
const mail = { async sendPasswordReset(email: string, token: string) { delivered.push({ email, token }); } };

function api(customMail = mail) {
  return createApp({
    config, database, checkDatabase: createDatabaseCheck(database), logger: pino({ level: "silent" }),
    auth: createAuthService(database, config, customMail),
  });
}

async function account(app = api()) {
  const email = `phase2.${namespace}.${emails.length}@example.test`;
  emails.push(email);
  const agent = request.agent(app);
  const csrf = await agent.get("/api/auth/csrf");
  const token: string = csrf.body.data.token;
  const response = await agent.post("/api/auth/register").set("Origin", config.FRONTEND_URL)
    .set("X-CSRF-Token", token).send({ name: "Integration Developer", email, password });
  expect(response.status).toBe(201);
  return { app, agent, csrf: token, email, response };
}

function responseCookies(response: request.Response): string[] {
  const values: unknown = response.headers["set-cookie"];
  if (!Array.isArray(values) || !values.every((value: unknown) => typeof value === "string")) {
    throw new Error("Expected Set-Cookie response headers");
  }
  return values;
}

function cookieValue(response: request.Response, name: string) {
  const values = responseCookies(response);
  const value = values.find((cookie) => cookie.startsWith(`${name}=`))?.split(";")[0]?.slice(name.length + 1);
  if (!value) throw new Error(`Missing cookie ${name}`);
  return value;
}

beforeAll(async () => {
  execFileSync(process.execPath, ["../node_modules/prisma/build/index.js", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url }, stdio: "pipe",
  });
  await database.$connect();
});

afterAll(async () => {
  try {
    await database.user.deleteMany({ where: { email: { in: emails } } });
  } finally {
    await database.$disconnect();
  }
});

describe("database-backed authentication API", () => {
  it("registers a persistent bcrypt user and returns only public profile fields with HttpOnly cookies", async () => {
    const { agent, email, response } = await account();
    const stored = await database.user.findUniqueOrThrow({ where: { email } });
    expect(await compare(password, stored.passwordHash)).toBe(true);
    expect(response.body.data.user.email).toBe(email);
    expect(response.body.data.user).not.toHaveProperty("passwordHash");
    expect(response.body.data).not.toHaveProperty("accessToken");
    const cookies = responseCookies(response);
    expect(cookies.filter((cookie) => cookie.includes("HttpOnly"))).toHaveLength(2);
    const raw = cookieValue(response, "devflow_refresh");
    expect(await database.refreshToken.findUnique({ where: { tokenHash: hashToken(raw) } })).not.toBeNull();
    expect(await database.refreshToken.findUnique({ where: { tokenHash: raw } })).toBeNull();
    expect((await agent.get("/api/auth/me")).body.data.user.id).toBe(stored.id);
  });

  it("rejects duplicate registration and authenticates normalized emails, but not incorrect passwords", async () => {
    const { agent, csrf, email } = await account();
    const duplicate = await agent.post("/api/auth/register").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf)
      .send({ name: "Duplicate", email, password });
    expect(duplicate.status).toBe(409);
    const bad = await agent.post("/api/auth/login").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf)
      .send({ email, password: "wrong-password" });
    expect(bad.status).toBe(401);
    expect(bad.body.error.code).toBe("INVALID_CREDENTIALS");
    const login = await agent.post("/api/auth/login").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf)
      .send({ email: ` ${email.toUpperCase()} `, password });
    expect(login.status).toBe(200);
    expect(login.body.data.user.email).toBe(email);
  });

  it("rotates refresh tokens and revokes the entire session on reuse", async () => {
    const { app, agent, csrf, response } = await account();
    const old = cookieValue(response, "devflow_refresh");
    const rotated = await agent.post("/api/auth/refresh").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf);
    expect(rotated.status).toBe(200);
    expect(cookieValue(rotated, "devflow_refresh")).not.toBe(old);
    expect((await agent.get("/api/auth/me")).status).toBe(200);
    const replay = await request(app).post("/api/auth/refresh").set("Origin", config.FRONTEND_URL)
      .set("X-CSRF-Token", csrf).set("Cookie", [`devflow_refresh=${old}`, `devflow_csrf=${csrf}`]);
    expect(replay.status).toBe(401);
    expect((await agent.get("/api/auth/me")).status).toBe(401);
  });

  it("handles concurrent refresh attempts atomically and invalidates both session copies", async () => {
    const { app, csrf, response } = await account();
    const raw = cookieValue(response, "devflow_refresh");
    const refresh = () => request(app).post("/api/auth/refresh").set("Origin", config.FRONTEND_URL)
      .set("X-CSRF-Token", csrf).set("Cookie", [`devflow_refresh=${raw}`, `devflow_csrf=${csrf}`]);
    const results = await Promise.all([refresh(), refresh()]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 401]);
    const token = await database.refreshToken.findUniqueOrThrow({ where: { tokenHash: hashToken(raw) }, include: { session: true } });
    expect(token.session.revokedAt).not.toBeNull();
  });

  it("logs out by revoking the database session, so a stolen access cookie cannot be reused", async () => {
    const { app, agent, csrf, response } = await account();
    const oldAccess = cookieValue(response, "devflow_access");
    const logout = await agent.post("/api/auth/logout").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf);
    expect(logout.status).toBe(200);
    expect((await agent.get("/api/auth/me")).status).toBe(401);
    expect((await request(app).get("/api/auth/me").set("Cookie", `devflow_access=${oldAccess}`)).status).toBe(401);
  });

  it("updates only the authenticated profile with validated name and HTTPS avatar", async () => {
    const { app, agent, csrf, email } = await account();
    const other = await account(app);
    const patch = (body: object) => agent.patch("/api/users/me").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf).send(body);
    expect((await request(app).patch("/api/users/me").send({ name: "Anonymous", avatarUrl: null })).status).toBe(401);
    expect((await agent.patch("/api/users/me").send({ name: "No CSRF", avatarUrl: null })).status).toBe(403);
    for (const avatarUrl of ["not-a-url", "http://example.test/a.png", "https://user:pass@example.test/a.png"]) {
      expect((await patch({ name: "Valid Name", avatarUrl })).status).toBe(400);
    }
    expect((await patch({ name: " ", avatarUrl: null })).status).toBe(400);
    expect((await patch({ name: "Valid Name", avatarUrl: null, email: other.email })).status).toBe(400);
    const response = await patch({ name: "  Updated Name  ", avatarUrl: "https://example.test/avatar.png" });
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ name: "Updated Name", email, avatarUrl: "https://example.test/avatar.png" });
    expect(response.body.data).not.toHaveProperty("passwordHash");
    expect((await agent.get("/api/auth/me")).body.data.user.name).toBe("Updated Name");
    expect((await other.agent.get("/api/auth/me")).body.data.user.name).toBe("Integration Developer");
    expect((await patch({ name: "Updated Name", avatarUrl: null })).body.data.avatarUrl).toBeNull();
  });

  it("changes passwords only with the current password and signs out every session", async () => {
    const { app, agent, csrf, email, response } = await account();
    const other = request.agent(app);
    const otherCsrf: string = (await other.get("/api/auth/csrf")).body.data.token;
    const otherLogin = await other.post("/api/auth/login").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", otherCsrf)
      .send({ email, password });
    expect(otherLogin.status).toBe(200);
    await agent.post("/api/auth/forgot-password").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf).send({ email });
    const reset = delivered.find((entry) => entry.email === email);
    if (!reset) throw new Error("Reset email was not delivered");
    const newPassword = "new-integration-password-123";
    const change = (currentPassword: string, nextPassword = newPassword) => agent.post("/api/auth/change-password")
      .set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf).send({ currentPassword, newPassword: nextPassword });
    expect((await request(app).post("/api/auth/change-password").send({ currentPassword: password, newPassword })).status).toBe(401);
    expect((await agent.post("/api/auth/change-password").send({ currentPassword: password, newPassword })).status).toBe(403);
    expect((await change(password, "short")).status).toBe(400);
    const incorrect = await change("incorrect-password");
    expect(incorrect.status).toBe(400);
    expect(incorrect.body.error.code).toBe("INVALID_CURRENT_PASSWORD");
    expect((await agent.get("/api/auth/me")).status).toBe(200);
    const changed = await change(password);
    expect(changed.status).toBe(200);
    expect(responseCookies(changed).filter((cookie) => cookie.includes("Max-Age=0") || cookie.includes("Expires=Thu, 01 Jan 1970"))).toHaveLength(2);
    expect((await other.get("/api/auth/me")).status).toBe(401);
    expect((await request(app).get("/api/auth/me").set("Cookie", `devflow_access=${cookieValue(response, "devflow_access")}`)).status).toBe(401);
    expect((await other.post("/api/auth/refresh").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", otherCsrf)).status).toBe(401);
    expect((await agent.post("/api/auth/reset-password").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf)
      .send({ token: reset.token, password: newPassword })).status).toBe(400);
    expect((await agent.post("/api/auth/login").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf).send({ email, password })).status).toBe(401);
    expect((await agent.post("/api/auth/login").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf).send({ email, password: newPassword })).status).toBe(200);
  });

  it("does not allow concurrent changes using the same previous password to overwrite each other", async () => {
    const { app, csrf, response, email } = await account();
    const access = cookieValue(response, "devflow_access");
    const submit = (newPassword: string) => request(app).post("/api/auth/change-password")
      .set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf)
      .set("Cookie", [`devflow_access=${access}`, `devflow_csrf=${csrf}`]).send({ currentPassword: password, newPassword });
    const passwords = ["first-new-password-123", "second-new-password-123"];
    const results = await Promise.all(passwords.map(submit));
    expect(results.filter((result) => result.status === 200)).toHaveLength(1);
    expect(results.filter((result) => [401, 409].includes(result.status))).toHaveLength(1);
    const user = await database.user.findUniqueOrThrow({ where: { email } });
    expect(await compare(passwords[results.findIndex((result) => result.status === 200)]!, user.passwordHash)).toBe(true);
  });

  it("resets passwords with a hashed single-use token, conceals unknown accounts, and revokes all sessions", async () => {
    const { app, agent, csrf, email, response } = await account();
    const forgot = await agent.post("/api/auth/forgot-password").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf).send({ email });
    const missing = await agent.post("/api/auth/forgot-password").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf)
      .send({ email: `missing.${namespace}@example.test` });
    expect(forgot.status).toBe(200);
    expect(missing.body).toEqual(forgot.body);
    const delivery = delivered.find((entry) => entry.email === email);
    if (!delivery) throw new Error("Reset email was not delivered");
    expect(await database.passwordResetToken.findUnique({ where: { tokenHash: hashToken(delivery.token) } })).not.toBeNull();
    const body = { token: delivery.token, password: "new-integration-password-123" };
    const reset = await agent.post("/api/auth/reset-password").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf).send(body);
    expect(reset.status).toBe(200);
    expect((await agent.get("/api/auth/me")).status).toBe(401);
    expect((await request(app).get("/api/auth/me").set("Cookie", `devflow_access=${cookieValue(response, "devflow_access")}`)).status).toBe(401);
    expect((await agent.post("/api/auth/reset-password").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf).send(body)).status).toBe(400);
    expect((await agent.post("/api/auth/login").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf).send({ email, password })).status).toBe(401);
    expect((await agent.post("/api/auth/login").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf).send({ email, password: body.password })).status).toBe(200);
  });

  it("rejects expired refresh and reset tokens", async () => {
    const { agent, csrf, response, email } = await account();
    await database.refreshToken.update({
      where: { tokenHash: hashToken(cookieValue(response, "devflow_refresh")) }, data: { expiresAt: new Date(0) },
    });
    expect((await agent.post("/api/auth/refresh").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf)).status).toBe(401);
    await agent.post("/api/auth/forgot-password").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf).send({ email });
    const delivery = delivered.find((entry) => entry.email === email);
    if (!delivery) throw new Error("Reset email was not delivered");
    await database.passwordResetToken.update({ where: { tokenHash: hashToken(delivery.token) }, data: { expiresAt: new Date(0) } });
    const reset = await agent.post("/api/auth/reset-password").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf)
      .send({ token: delivery.token, password: "new-integration-password-123" });
    expect(reset.status).toBe(400);
    expect(reset.body.error.code).toBe("INVALID_RESET_TOKEN");
  });

  it("surfaces mail delivery failures and removes undelivered reset tokens", async () => {
    const failing = api({ async sendPasswordReset() { throw new ApiError(503, "EMAIL_UNAVAILABLE", "Email delivery failed"); } });
    const { agent, csrf, email } = await account(failing);
    const response = await agent.post("/api/auth/forgot-password").set("Origin", config.FRONTEND_URL).set("X-CSRF-Token", csrf).send({ email });
    expect(response.status).toBe(503);
    const user = await database.user.findUniqueOrThrow({ where: { email } });
    expect(await database.passwordResetToken.count({ where: { userId: user.id } })).toBe(0);
  });

  it("uses secure host-only cookies with short access expiry for HTTPS deployments", async () => {
    const secureConfig = { ...config, COOKIE_SECURE: true, COOKIE_SAME_SITE: "none" as const };
    const app = createApp({
      config: secureConfig, database, checkDatabase: createDatabaseCheck(database), logger: pino({ level: "silent" }),
      auth: createAuthService(database, secureConfig, mail),
    });
    const csrf = await request(app).get("/api/auth/csrf");
    const token: string = csrf.body.data.token;
    const email = `phase2.${namespace}.${emails.length}@example.test`;
    emails.push(email);
    const response = await request(app).post("/api/auth/register").set("Origin", config.FRONTEND_URL)
      .set("X-CSRF-Token", token).set("Cookie", `__Host-devflow_csrf=${token}`)
      .send({ name: "Secure Developer", email, password });
    expect(response.status).toBe(201);
    for (const cookie of responseCookies(response)) {
      expect(cookie).toContain("Secure");
      expect(cookie).toContain("HttpOnly");
      expect(cookie).toContain("Path=/");
      expect(cookie).toContain("SameSite=None");
      expect(cookie).not.toContain("Domain=");
      expect(cookie).toMatch(/^__Host-devflow_/);
    }
    const access = responseCookies(response).find((cookie) => cookie.startsWith("__Host-devflow_access="));
    expect(access).toBeDefined();
    const maxAge = access?.match(/Max-Age=(\d+)/)?.[1];
    expect(Number(maxAge)).toBeGreaterThan(0);
    expect(Number(maxAge)).toBeLessThanOrEqual(900);
  });
});

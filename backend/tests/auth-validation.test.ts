import { describe, expect, it, vi } from "vitest";
import { loginSchema, registerSchema } from "../src/validators/auth.validators.ts";
import { testApp, testConfig } from "./helpers.ts";
import request from "supertest";
import { SignJWT } from "jose";

describe("authentication validation and request protection", () => {
  it("normalizes identity fields and rejects overlong UTF-8 passwords and unknown properties", () => {
    expect(registerSchema.parse({
      name: "  Alex Morgan  ", email: " ALEX@EXAMPLE.TEST ", password: "development-password",
    })).toEqual({ name: "Alex Morgan", email: "alex@example.test", password: "development-password" });
    expect(registerSchema.safeParse({ name: "Alex", email: "alex@example.test", password: "é".repeat(37) }).success).toBe(false);
    expect(registerSchema.safeParse({ name: "Alex", email: "alex@example.test", password: "development-password", role: "OWNER" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "bad", password: "" }).success).toBe(false);
  });

  it("protects me without cookies and mutations without origin-bound CSRF verification", async () => {
    const { app } = testApp(async () => {});
    expect((await request(app).get("/api/auth/me")).status).toBe(401);
    const denied = await request(app).post("/api/auth/login").send({ email: "alex@example.test", password: "password" });
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe("CSRF_FAILED");
  });

  it("validates bodies before touching the database, with HttpOnly CSRF cookies and no caching", async () => {
    const { app } = testApp(async () => {});
    const agent = request.agent(app);
    const csrf = await agent.get("/api/auth/csrf");
    expect(csrf.headers["cache-control"]).toBe("no-store");
    expect(csrf.headers["set-cookie"]).toEqual(expect.arrayContaining([expect.stringContaining("HttpOnly")]));
    const response = await agent.post("/api/auth/register").set("Origin", "http://localhost:3000")
      .set("X-CSRF-Token", csrf.body.data.token).send({ name: "A", email: "invalid", password: "short" });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects expired and forged access tokens without accessing protected database records", async () => {
    const { auth, database } = testApp(async () => {});
    const lookup = vi.spyOn(database.session, "findUnique");
    const expired = await new SignJWT({ sid: "session" })
      .setProtectedHeader({ alg: "HS256" }).setSubject("user")
      .setIssuer("devflow-api").setAudience("devflow-web").setExpirationTime(1)
      .sign(new TextEncoder().encode(testConfig.JWT_SECRET));
    const forged = await new SignJWT({ sid: "session" })
      .setProtectedHeader({ alg: "HS256" }).setSubject("user")
      .setIssuer("devflow-api").setAudience("devflow-web").setExpirationTime("15m")
      .sign(new TextEncoder().encode("different-test-secret-".repeat(3)));
    await expect(auth.authenticate(expired)).rejects.toMatchObject({ status: 401 });
    await expect(auth.authenticate(forged)).rejects.toMatchObject({ status: 401 });
    expect(lookup).not.toHaveBeenCalled();
  });

  it("limits credential attempts to 20 per 15 minutes with a clear error", async () => {
    const { app } = testApp(async () => {});
    for (let index = 0; index < 20; index++) {
      await request(app).post("/api/auth/login").send({});
    }
    const rejected = await request(app).post("/api/auth/login").send({});
    expect(rejected.status).toBe(429);
    expect(rejected.body.error.code).toBe("AUTH_RATE_LIMITED");
    expect(rejected.headers["retry-after"]).toBeDefined();
  });
});

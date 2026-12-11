import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { testApp, testConfig } from "./helpers.ts";
import { pino } from "pino";

function app(checkDatabase = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)) {
  return testApp(checkDatabase).app;
}

describe("API foundation", () => {
  it("keeps liveness independent from database availability", async () => {
    const check = vi.fn<() => Promise<void>>().mockRejectedValue(new Error("offline"));
    const response = await request(app(check)).get("/api/health");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: { status: "ok", service: "devflow-api" } });
    expect(check).not.toHaveBeenCalled();
    expect(response.headers["x-powered-by"]).toBeUndefined();
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("checks the database before declaring readiness", async () => {
    const check = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const response = await request(app(check)).get("/api/health/ready");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: { status: "ready", database: "connected" } });
    expect(check).toHaveBeenCalledOnce();
  });

  it("returns an explicit unavailable error without exposing database details", async () => {
    const response = await request(app(vi.fn<() => Promise<void>>().mockRejectedValue(new Error("private connection string"))))
      .get("/api/health/ready");
    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      error: { code: "DATABASE_UNAVAILABLE", message: "Database is unavailable" },
    });
  });

  it("allows only configured browser origins with credentials", async () => {
    const api = app();
    const allowed = await request(api).get("/api/health").set("Origin", "http://localhost:3000");
    expect(allowed.headers["access-control-allow-origin"]).toBe("http://localhost:3000");
    expect(allowed.headers["access-control-allow-credentials"]).toBe("true");
    const denied = await request(api).get("/api/health").set("Origin", "https://untrusted.example");
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe("ORIGIN_NOT_ALLOWED");
    expect(denied.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("returns consistent errors for missing routes and malformed bodies", async () => {
    const api = app();
    const missing = await request(api).get("/not-a-route");
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ error: { code: "NOT_FOUND", message: "Route not found" } });
    const invalid = await request(api).post("/api/projects").set("Content-Type", "application/json").send("{");
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe("INVALID_JSON");
  });

  it("omits query strings, referrers and credentials from request logs", async () => {
    let output = "";
    const logger = pino({ level: "info" }, { write(chunk: string) { output += chunk; } });
    const api = testApp(vi.fn<() => Promise<void>>().mockResolvedValue(undefined), undefined, undefined, logger).app;
    await request(api).get("/api/missing?token=private-query").set("Referer", "https://example.test/?token=private-referrer")
      .set("Cookie", "session=private-cookie").set("Authorization", "Bearer private-auth");
    expect(output).toContain("/api/missing");
    expect(output).not.toContain("private-query");
    expect(output).not.toContain("private-referrer");
    expect(output).not.toContain("private-cookie");
    expect(output).not.toContain("private-auth");
  });

  it("enforces the API rate limit using the shared error envelope", async () => {
    const api = app();
    for (let index = 0; index < 300; index++) {
      await request(api).get("/api/missing");
    }
    const response = await request(api).get("/api/missing");
    expect(response.status).toBe(429);
    expect(response.body.error.code).toBe("RATE_LIMITED");
    expect(response.headers["retry-after"]).toBeDefined();
  });

  it("fails closed when the production rate-limit database is unavailable", async () => {
    const config = {
      ...testConfig, NODE_ENV: "production" as const, COOKIE_SECURE: true,
      DATABASE_URL: "postgresql://test:test@127.0.0.1:1/devflow_test",
    };
    const { app: api, database } = testApp(vi.fn<() => Promise<void>>().mockResolvedValue(undefined), config);
    try {
      const response = await request(api).get("/api/missing");
      expect(response.status).toBe(500);
      expect(response.body.error.code).toBe("INTERNAL_ERROR");
    } finally {
      await database.$disconnect();
    }
  });
});

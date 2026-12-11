import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import express from "express";
import { rateLimit } from "express-rate-limit";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase } from "../src/config/database.ts";
import { rateLimitStore } from "../src/services/rate-limit-store.ts";
import { createApp } from "../src/app.ts";
import { createAuthService } from "../src/services/auth.service.ts";
import { testConfig } from "./helpers.ts";
import { pino } from "pino";
import { removeExpiredRecords } from "../src/services/maintenance.service.ts";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith("_test")) {
  throw new Error("TEST_DATABASE_URL must point to a dedicated database with a name ending in _test");
}
const database = createDatabase(url);
const prefix = `phase7-${randomUUID()}`;

beforeAll(async () => {
  execFileSync(process.execPath, ["../node_modules/prisma/build/index.js", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url }, stdio: "pipe",
  });
  await database.$connect();
});

afterAll(async () => {
  try {
    await database.rateLimitBucket.deleteMany({ where: { key: { startsWith: `${prefix}:` } } });
  } finally {
    await database.$disconnect();
  }
});

describe("shared PostgreSQL rate limits", () => {
  it("atomically counts concurrent requests, resets expired windows, and isolates limiter namespaces", async () => {
    const first = rateLimitStore(database, prefix);
    const second = rateLimitStore(database, prefix);
    const other = rateLimitStore(database, `${prefix}-other`);
    rateLimit({ windowMs: 60_000, store: first });
    rateLimit({ windowMs: 60_000, store: second });
    rateLimit({ windowMs: 60_000, store: other });
    try {
      const results = await Promise.all(Array.from({ length: 20 }, (_, index) =>
        (index % 2 ? first : second).increment("client")));
      expect(results.map((result) => result.totalHits).sort((a, b) => a - b))
        .toEqual(Array.from({ length: 20 }, (_, index) => index + 1));
      expect((await other.increment("client")).totalHits).toBe(1);
      const bucket = await database.rateLimitBucket.findFirstOrThrow({ where: { key: { startsWith: `${prefix}:` } } });
      expect(bucket.key).not.toContain("client");
      await database.rateLimitBucket.update({ where: { key: bucket.key }, data: { resetAt: new Date(0) } });
      expect((await first.increment("client")).totalHits).toBe(1);
      await second.resetKey("client");
      expect((await first.increment("client")).totalHits).toBe(1);
    } finally {
      await other.resetKey("client");
    }
  });

  it("enforces the same limit across separate application instances", async () => {
    const instance = () => {
      const app = express();
      app.use(rateLimit({ windowMs: 60_000, limit: 2, store: rateLimitStore(database, prefix) }));
      app.get("/", (_request, response) => response.sendStatus(204));
      return app;
    };
    const one = instance();
    const two = instance();
    expect((await request(one).get("/")).status).toBe(204);
    expect((await request(two).get("/")).status).toBe(204);
    expect((await request(one).get("/")).status).toBe(429);
  });

  it("uses the shared credential limit in production application instances", async () => {
    const config = {
      ...testConfig, DATABASE_URL: url, NODE_ENV: "production" as const, TRUST_PROXY_HOPS: 1,
      COOKIE_SECURE: true, FRONTEND_URL: "https://devflow.example", CORS_ORIGINS: ["https://devflow.example"],
    };
    const instance = () => createApp({
      config, database, logger: pino({ level: "silent" }), checkDatabase: async () => {},
      auth: createAuthService(database, config, { async sendPasswordReset() {} }),
    });
    const one = instance();
    const two = instance();
    const address = `198.18.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 254) + 1}`;
    try {
      for (let index = 0; index < 20; index++) {
        const response = await request(index % 2 ? one : two).post("/api/auth/login").set("X-Forwarded-For", address);
        expect(response.status).toBe(403);
      }
      const response = await request(two).post("/api/auth/login").set("X-Forwarded-For", address);
      expect(response.status).toBe(429);
      expect(response.body.error.code).toBe("AUTH_RATE_LIMITED");
    } finally {
      await rateLimitStore(database, "api").resetKey(address);
      await rateLimitStore(database, "credentials").resetKey(address);
    }
  });

  it("removes expired records but retains live sessions, reset tokens, and limits", async () => {
    await expect(database.$transaction(async (transaction) => {
      const email = `${prefix}@example.test`;
      const user = await transaction.user.create({ data: { email, name: "Maintenance test", passwordHash: "fixture" } });
      const past = new Date(Date.now() - 60_000);
      const future = new Date(Date.now() + 60_000);
      const expired = await transaction.session.create({ data: { userId: user.id, authVersion: 0, expiresAt: past } });
      const live = await transaction.session.create({ data: { userId: user.id, authVersion: 0, expiresAt: future } });
      await transaction.passwordResetToken.createMany({ data: [
        { userId: user.id, tokenHash: `${prefix}-expired`, expiresAt: past },
        { userId: user.id, tokenHash: `${prefix}-live`, expiresAt: future },
      ] });
      await transaction.rateLimitBucket.createMany({ data: [
        { key: `${prefix}:expired`, hits: 1, resetAt: past },
        { key: `${prefix}:live`, hits: 1, resetAt: future },
      ] });
      await removeExpiredRecords(transaction);
      expect(await transaction.session.findUnique({ where: { id: expired.id } })).toBeNull();
      expect(await transaction.session.findUnique({ where: { id: live.id } })).not.toBeNull();
      expect(await transaction.passwordResetToken.findUnique({ where: { tokenHash: `${prefix}-expired` } })).toBeNull();
      expect(await transaction.passwordResetToken.findUnique({ where: { tokenHash: `${prefix}-live` } })).not.toBeNull();
      expect(await transaction.rateLimitBucket.findUnique({ where: { key: `${prefix}:expired` } })).toBeNull();
      expect(await transaction.rateLimitBucket.findUnique({ where: { key: `${prefix}:live` } })).not.toBeNull();
      throw new Error("rollback maintenance fixtures");
    })).rejects.toThrow("rollback maintenance fixtures");
  });
});

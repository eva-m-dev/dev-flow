import { describe, expect, it } from "vitest";
import { parseEnvironment } from "../src/config/env.ts";

const valid = {
  DATABASE_URL: "postgresql://user:password@localhost:5432/devflow",
  CORS_ORIGINS: "http://localhost:3000, https://devflow.example",
  JWT_SECRET: "test-secret-not-a-real-key-".repeat(3),
  FRONTEND_URL: "http://localhost:3000",
};

describe("environment validation", () => {
  it("normalizes origins and parses numeric configuration", () => {
    const config = parseEnvironment({ ...valid, PORT: "4100" });
    expect(config.PORT).toBe(4100);
    expect(config.CORS_ORIGINS).toEqual(["http://localhost:3000", "https://devflow.example"]);
  });

  it.each([
    { DATABASE_URL: undefined },
    { DATABASE_URL: "https://not-a-database.example" },
    { CORS_ORIGINS: "*" },
    { CORS_ORIGINS: "" },
    { CORS_ORIGINS: "https://devflow.example/path" },
    { PORT: "0" },
    { TRUST_PROXY_HOPS: "-1" },
    { JWT_SECRET: "short" },
    { NODE_ENV: "production", COOKIE_SECURE: "false" },
    { NODE_ENV: "production", COOKIE_SECURE: "true" },
    { COOKIE_SAME_SITE: "none", COOKIE_SECURE: "false" },
    { FRONTEND_URL: "https://untrusted.example" },
    { SMTP_USER: "user", SMTP_PASSWORD: "" },
  ])("rejects invalid startup configuration: %j", (override) => {
    expect(() => parseEnvironment({ ...valid, ...override })).toThrow();
  });

  it("accepts explicitly secure production browser origins", () => {
    expect(parseEnvironment({
      ...valid, NODE_ENV: "production", COOKIE_SECURE: "true",
      CORS_ORIGINS: "https://devflow.example", FRONTEND_URL: "https://devflow.example",
    }).NODE_ENV).toBe("production");
  });
});

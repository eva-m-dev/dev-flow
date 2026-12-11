import { pino, type Logger } from "pino";
import { createApp } from "../src/app.ts";
import { createDatabase } from "../src/config/database.ts";
import { parseEnvironment } from "../src/config/env.ts";
import { createAuthService } from "../src/services/auth.service.ts";
import { createMailService } from "../src/services/mail.service.ts";
import type { DatabaseCheck } from "../src/services/health.service.ts";
import type { MailService } from "../src/services/mail.service.ts";

export const testConfig = parseEnvironment({
  NODE_ENV: "test",
  DATABASE_URL: "postgresql://test:test@localhost:5432/devflow_test",
  CORS_ORIGINS: "http://localhost:3000",
  FRONTEND_URL: "http://localhost:3000",
  JWT_SECRET: "test-secret-not-a-real-key-".repeat(3),
});

export function testApp(checkDatabase: DatabaseCheck, config = testConfig, mail?: MailService, logger: Logger = pino({ level: "silent" })) {
  const database = createDatabase(config.DATABASE_URL);
  const auth = createAuthService(database, config, mail ?? createMailService(config));
  return { app: createApp({ config, auth, database, checkDatabase, logger }), database, auth };
}

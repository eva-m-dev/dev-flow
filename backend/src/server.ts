import { pino } from "pino";
import { createApp } from "./app.ts";
import { createDatabase } from "./config/database.ts";
import { parseEnvironment } from "./config/env.ts";
import { createDatabaseCheck } from "./services/health.service.ts";
import { createAuthService } from "./services/auth.service.ts";
import { createMailService } from "./services/mail.service.ts";

const bootstrapLogger = pino();

async function start() {
  const config = parseEnvironment(process.env);
  const logger = pino({ level: config.LOG_LEVEL });
  const database = createDatabase(config.DATABASE_URL);

  try {
    await database.$connect();
    await createDatabaseCheck(database)();
  } catch (error) {
    await database.$disconnect();
    throw error;
  }

  const app = createApp({
    config, logger, database, checkDatabase: createDatabaseCheck(database),
    auth: createAuthService(database, config, createMailService(config)),
  });
  const server = app.listen(config.PORT, "0.0.0.0", () => {
    logger.info({ port: config.PORT }, "DevFlow API listening");
  });
  server.on("error", (error) => {
    logger.fatal({ err: error }, "HTTP server failed");
    void database.$disconnect().finally(() => process.exit(1));
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, "Shutting down");
    const timeout = setTimeout(() => {
      logger.fatal("Graceful shutdown timed out");
      process.exit(1);
    }, 10_000);
    timeout.unref();
    server.close((error) => {
      void database.$disconnect().then(() => {
        clearTimeout(timeout);
        if (error) logger.error({ err: error }, "HTTP server shutdown failed");
        process.exit(error ? 1 : 0);
      }).catch((disconnectError: unknown) => {
        logger.error({ err: disconnectError }, "Database shutdown failed");
        process.exit(1);
      });
    });
  };
  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
}

void start().catch((error: unknown) => {
  bootstrapLogger.fatal({ err: error }, "DevFlow API startup failed");
  process.exit(1);
});

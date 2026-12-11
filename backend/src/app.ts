import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { pinoHttp } from "pino-http";
import type { Logger } from "pino";
import type { Environment } from "./config/env.ts";
import type { DatabaseCheck } from "./services/health.service.ts";
import { healthRoutes } from "./routes/health.routes.ts";
import { errorHandler } from "./middleware/error-handler.ts";
import { ApiError } from "./utils/api-error.ts";
import { authRoutes } from "./routes/auth.routes.ts";
import type { AuthService } from "./services/auth.service.ts";
import type { PrismaClient } from "@prisma/client";
import { resourceRoutes } from "./routes/resources.routes.ts";
import { collaborationRoutes } from "./routes/collaboration.routes.ts";
import { createMailService, type InvitationMailService } from "./services/mail.service.ts";
import { dashboardRoutes } from "./routes/dashboard.routes.ts";
import { rateLimitStore } from "./services/rate-limit-store.ts";
import { profileRoutes } from "./routes/profile.routes.ts";

interface AppOptions {
  config: Environment;
  checkDatabase: DatabaseCheck;
  logger: Logger;
  auth: AuthService;
  database: PrismaClient;
  invitationMail?: InvitationMailService;
}

export function createApp({ config, checkDatabase, logger, auth, database, invitationMail }: AppOptions) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.TRUST_PROXY_HOPS);
  app.use(pinoHttp({
    logger,
    redact: ["req.url", "req.query", "req.headers.authorization", "req.headers.cookie", "req.headers.referer", "req.headers.x-csrf-token", "res.headers.set-cookie"],
    customProps: (request) => ({ path: request.url?.split("?")[0] }),
  }));
  app.use(helmet());
  app.use(cors({
    credentials: true,
    origin(origin, callback) {
      if (!origin || config.CORS_ORIGINS.includes(origin)) {
        callback(null, true);
      } else {
        callback(new ApiError(403, "ORIGIN_NOT_ALLOWED", "Origin is not allowed"));
      }
    },
  }));
  app.use("/api/health", healthRoutes(checkDatabase));
  app.use("/api", rateLimit({
    windowMs: 15 * 60 * 1_000,
    limit: 300,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    ...(config.NODE_ENV === "production" ? { store: rateLimitStore(database, "api") } : {}),
    handler: (request, _response, next) => {
      request.log.warn("API rate limit exceeded");
      next(new ApiError(429, "RATE_LIMITED", "Too many requests; please try again later"));
    },
  }));
  app.use(express.json({ limit: "1mb" }));
  app.use("/api/auth", authRoutes(auth, config, database));
  app.use("/api", dashboardRoutes(database, auth, config));
  app.use("/api", profileRoutes(database, auth, config));
  app.use("/api", collaborationRoutes(database, auth, config, invitationMail ?? createMailService(config)));
  app.use("/api", resourceRoutes(database, auth, config));
  app.use((_request, _response, next) => {
    next(new ApiError(404, "NOT_FOUND", "Route not found"));
  });
  app.use(errorHandler);
  return app;
}

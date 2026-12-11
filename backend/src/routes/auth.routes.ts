import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { Environment } from "../config/env.ts";
import type { AuthService } from "../services/auth.service.ts";
import { authController } from "../controllers/auth.controller.ts";
import { authenticate } from "../middleware/authenticate.ts";
import { requireCsrf } from "../middleware/csrf.ts";
import { validateBody } from "../middleware/validate.ts";
import { changePasswordSchema, forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema } from "../validators/auth.validators.ts";
import { ApiError } from "../utils/api-error.ts";
import type { PrismaClient } from "@prisma/client";
import { rateLimitStore } from "../services/rate-limit-store.ts";

export function authRoutes(auth: AuthService, config: Environment, database: PrismaClient) {
  const router = Router();
  const controller = authController(auth, config);
  const csrf = requireCsrf(config);
  const credentialsLimit = rateLimit({
    windowMs: 15 * 60 * 1_000,
    limit: 20,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    ...(config.NODE_ENV === "production" ? { store: rateLimitStore(database, "credentials") } : {}),
    handler: (_request, _response, next) => {
      next(new ApiError(429, "AUTH_RATE_LIMITED", "Too many authentication attempts. Please try again later."));
    },
  });
  const recoveryLimit = rateLimit({
    windowMs: 60 * 60 * 1_000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    ...(config.NODE_ENV === "production" ? { store: rateLimitStore(database, "recovery") } : {}),
    handler: (_request, _response, next) => {
      next(new ApiError(429, "AUTH_RATE_LIMITED", "Too many recovery attempts. Please try again later."));
    },
  });
  router.use((_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });
  router.get("/csrf", controller.csrf);
  router.post("/register", credentialsLimit, csrf, validateBody(registerSchema), controller.register);
  router.post("/login", credentialsLimit, csrf, validateBody(loginSchema), controller.login);
  router.post("/refresh", csrf, controller.refresh);
  router.post("/logout", csrf, controller.logout);
  router.get("/me", authenticate(auth, config), controller.me);
  router.post("/forgot-password", recoveryLimit, csrf, validateBody(forgotPasswordSchema), controller.forgotPassword);
  router.post("/reset-password", credentialsLimit, csrf, validateBody(resetPasswordSchema), controller.resetPassword);
  router.post("/change-password", credentialsLimit, authenticate(auth, config), csrf, validateBody(changePasswordSchema), controller.changePassword);
  return router;
}

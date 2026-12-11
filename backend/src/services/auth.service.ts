import { compare, hash } from "bcrypt";
import { Prisma } from "@prisma/client";
import type { PrismaClient, Session, User } from "@prisma/client";
import { errors as jwtErrors } from "jose";
import type { Environment } from "../config/env.ts";
import { publicUserSelect } from "../types/auth.ts";
import type { PublicUser } from "../types/auth.ts";
import type { RegisterInput, LoginInput, ResetPasswordInput, ChangePasswordInput } from "../validators/auth.validators.ts";
import type { MailService } from "./mail.service.ts";
import { ApiError } from "../utils/api-error.ts";
import {
  createAccessToken, hashToken, randomToken, verifyAccessToken,
  SESSION_MILLISECONDS, RESET_MILLISECONDS,
} from "../utils/tokens.ts";

const dummyPasswordHash = hash(randomToken(), 12);
const unauthorized = () => new ApiError(401, "UNAUTHENTICATED", "Your session has expired. Please sign in again.");
const invalidReset = () => new ApiError(400, "INVALID_RESET_TOKEN", "This reset link is invalid or has expired.");

export interface AuthSession {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

export function createAuthService(database: PrismaClient, config: Environment, mail: MailService) {
  async function issueSession(user: User, transaction: Prisma.TransactionClient = database) {
    const refreshToken = randomToken();
    const expiresAt = new Date(Date.now() + SESSION_MILLISECONDS);
    const session = await transaction.session.create({
      data: {
        userId: user.id,
        authVersion: user.authVersion,
        expiresAt,
        refreshTokens: { create: { tokenHash: hashToken(refreshToken), expiresAt } },
      },
      include: { user: { select: publicUserSelect } },
    });
    return sessionResponse(session, session.user, refreshToken);
  }

  async function sessionResponse(session: Session, user: PublicUser, refreshToken: string): Promise<AuthSession> {
    return {
      user,
      refreshToken,
      expiresAt: session.expiresAt,
      accessToken: await createAccessToken(config.JWT_SECRET, user.id, session.id, session.expiresAt),
    };
  }

  return {
    async register(input: RegisterInput) {
      const passwordHash = await hash(input.password, 12);
      try {
        return await database.$transaction(async (transaction) => {
          const user = await transaction.user.create({ data: { name: input.name, email: input.email, passwordHash } });
          return issueSession(user, transaction);
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw new ApiError(409, "EMAIL_IN_USE", "An account with this email already exists.");
        }
        throw error;
      }
    },

    async login(input: LoginInput) {
      const user = await database.user.findUnique({ where: { email: input.email } });
      const matches = await compare(input.password, user?.passwordHash ?? await dummyPasswordHash);
      if (!user || !matches) {
        throw new ApiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
      }
      return issueSession(user);
    },

    async authenticate(token: string | undefined): Promise<PublicUser> {
      if (!token) throw unauthorized();
      let subject: string;
      let sessionId: string;
      try {
        const { payload } = await verifyAccessToken(config.JWT_SECRET, token);
        if (typeof payload.sub !== "string" || typeof payload.sid !== "string") throw unauthorized();
        subject = payload.sub;
        sessionId = payload.sid;
      } catch (error) {
        if (error instanceof jwtErrors.JOSEError) throw unauthorized();
        throw error;
      }
      const session = await database.session.findUnique({
        where: { id: sessionId },
        include: { user: true },
      });
      if (!session || session.userId !== subject || session.revokedAt ||
        session.expiresAt.getTime() <= Date.now() || session.authVersion !== session.user.authVersion) {
        throw unauthorized();
      }
      return database.user.findUniqueOrThrow({ where: { id: subject }, select: publicUserSelect });
    },

    async refresh(rawToken: string | undefined) {
      if (!rawToken || !/^[a-f0-9]{64}$/.test(rawToken)) throw unauthorized();
      const refreshToken = randomToken();
      const result = await database.$transaction(async (transaction) => {
        const token = await transaction.refreshToken.findUnique({
          where: { tokenHash: hashToken(rawToken) },
          include: { session: { include: { user: true } } },
        });
        const now = new Date();
        if (!token || token.expiresAt <= now || token.session.expiresAt <= now ||
          token.session.revokedAt || token.session.authVersion !== token.session.user.authVersion) return null;
        if (token.usedAt) {
          await transaction.session.update({ where: { id: token.sessionId }, data: { revokedAt: now } });
          return null;
        }
        const claimed = await transaction.refreshToken.updateMany({
          where: { id: token.id, usedAt: null },
          data: { usedAt: now },
        });
        if (claimed.count !== 1) {
          await transaction.session.update({ where: { id: token.sessionId }, data: { revokedAt: now } });
          return null;
        }
        await transaction.refreshToken.create({
          data: { sessionId: token.sessionId, tokenHash: hashToken(refreshToken), expiresAt: token.session.expiresAt },
        });
        const user = await transaction.user.findUniqueOrThrow({
          where: { id: token.session.userId }, select: publicUserSelect,
        });
        return { session: token.session, user };
      });
      // Invalid/replayed tokens must revoke the session in a committed transaction.
      if (!result) throw unauthorized();
      return sessionResponse(result.session, result.user, refreshToken);
    },

    async logout(rawToken: string | undefined) {
      if (!rawToken) return;
      const token = await database.refreshToken.findUnique({ where: { tokenHash: hashToken(rawToken) } });
      if (token) {
        await database.session.updateMany({
          where: { id: token.sessionId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
    },

    async forgotPassword(email: string) {
      const user = await database.user.findUnique({ where: { email } });
      if (!user) return;
      const token = randomToken();
      const tokenHash = hashToken(token);
      await database.$transaction([
        database.passwordResetToken.updateMany({
          where: { userId: user.id, usedAt: null },
          data: { usedAt: new Date() },
        }),
        database.passwordResetToken.create({
          data: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() + RESET_MILLISECONDS) },
        }),
      ]);
      try {
        await mail.sendPasswordReset(user.email, token);
      } catch (error) {
        await database.passwordResetToken.deleteMany({ where: { tokenHash } });
        throw error;
      }
    },

    async resetPassword(input: ResetPasswordInput) {
      const passwordHash = await hash(input.password, 12);
      await database.$transaction(async (transaction) => {
        const token = await transaction.passwordResetToken.findUnique({ where: { tokenHash: hashToken(input.token) } });
        const now = new Date();
        if (!token || token.usedAt || token.expiresAt <= now) throw invalidReset();
        const claimed = await transaction.passwordResetToken.updateMany({
          where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
          data: { usedAt: now },
        });
        if (claimed.count !== 1) throw invalidReset();
        await transaction.user.update({
          where: { id: token.userId }, data: { passwordHash, authVersion: { increment: 1 } },
        });
        await transaction.session.updateMany({
          where: { userId: token.userId, revokedAt: null }, data: { revokedAt: now },
        });
        await transaction.passwordResetToken.updateMany({
          where: { userId: token.userId, usedAt: null }, data: { usedAt: now },
        });
      });
    },

    async changePassword(userId: string, input: ChangePasswordInput) {
      const user = await database.user.findUniqueOrThrow({ where: { id: userId } });
      if (!await compare(input.currentPassword, user.passwordHash)) {
        throw new ApiError(400, "INVALID_CURRENT_PASSWORD", "Current password is incorrect.");
      }
      const passwordHash = await hash(input.newPassword, 12);
      await database.$transaction(async (transaction) => {
        const updated = await transaction.user.updateMany({
          where: { id: userId, passwordHash: user.passwordHash, authVersion: user.authVersion },
          data: { passwordHash, authVersion: { increment: 1 } },
        });
        if (updated.count !== 1) {
          throw new ApiError(409, "PASSWORD_CHANGED", "Your password changed. Sign in again and retry.");
        }
        const now = new Date();
        await transaction.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
        await transaction.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } });
      });
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;

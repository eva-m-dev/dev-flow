import { createHash, randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";

export const ACCESS_TOKEN_SECONDS = 15 * 60;
export const SESSION_MILLISECONDS = 7 * 24 * 60 * 60 * 1_000;
export const RESET_MILLISECONDS = 60 * 60 * 1_000;

export function randomToken() {
  return randomBytes(32).toString("hex");
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function createAccessToken(secret: string, userId: string, sessionId: string, expiresAt: Date) {
  return new SignJWT({ sid: sessionId })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer("devflow-api")
    .setAudience("devflow-web")
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(Math.min(Math.floor(expiresAt.getTime() / 1_000), Math.floor(Date.now() / 1_000) + ACCESS_TOKEN_SECONDS))
    .sign(new TextEncoder().encode(secret));
}

export function verifyAccessToken(secret: string, token: string) {
  return jwtVerify(token, new TextEncoder().encode(secret), {
    issuer: "devflow-api",
    audience: "devflow-web",
    algorithms: ["HS256"],
  });
}

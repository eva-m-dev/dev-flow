import type { Prisma } from "@prisma/client";

export async function removeExpiredRecords(database: Prisma.TransactionClient) {
  const [clock] = await database.$queryRaw<{ now: Date }[]>`
    SELECT CURRENT_TIMESTAMP AT TIME ZONE 'UTC' AS "now"
  `;
  if (!clock) throw new Error("Database clock returned no result");
  const [sessions, passwordResets, rateLimits] = await Promise.all([
    database.session.deleteMany({ where: { expiresAt: { lt: clock.now } } }),
    database.passwordResetToken.deleteMany({ where: { expiresAt: { lt: clock.now } } }),
    database.rateLimitBucket.deleteMany({ where: { resetAt: { lt: clock.now } } }),
  ]);
  return { sessions: sessions.count, passwordResets: passwordResets.count, rateLimits: rateLimits.count };
}

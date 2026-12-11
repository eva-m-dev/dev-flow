import { createHash } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import type { Store } from "express-rate-limit";

export function rateLimitStore(database: PrismaClient, prefix: string): Store {
  let windowMs = 0;
  const bucketKey = (key: string) => `${prefix}:${createHash("sha256").update(key).digest("hex")}`;

  return {
    prefix,
    init(options) {
      windowMs = options.windowMs;
    },
    async increment(key) {
      const rows = await database.$queryRaw<{ totalHits: number; resetTime: Date }[]>`
        INSERT INTO "RateLimitBucket" ("key", "hits", "resetAt")
        VALUES (${bucketKey(key)}, 1, (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') + ${windowMs} * interval '1 millisecond')
        ON CONFLICT ("key") DO UPDATE SET
          "hits" = CASE WHEN "RateLimitBucket"."resetAt" <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
            THEN 1 ELSE "RateLimitBucket"."hits" + 1 END,
          "resetAt" = CASE WHEN "RateLimitBucket"."resetAt" <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
            THEN (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') + ${windowMs} * interval '1 millisecond'
            ELSE "RateLimitBucket"."resetAt" END
        RETURNING "hits" AS "totalHits", "resetAt" AS "resetTime"
      `;
      const result = rows[0];
      if (!result) throw new Error("Rate limit increment returned no result");
      return result;
    },
    async decrement(key) {
      await database.rateLimitBucket.updateMany({
        where: { key: bucketKey(key), hits: { gt: 0 } },
        data: { hits: { decrement: 1 } },
      });
    },
    async resetKey(key) {
      await database.rateLimitBucket.deleteMany({ where: { key: bucketKey(key) } });
    },
  };
}

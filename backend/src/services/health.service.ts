import type { PrismaClient } from "@prisma/client";

export type DatabaseCheck = () => Promise<void>;

export function createDatabaseCheck(database: PrismaClient): DatabaseCheck {
  return async () => {
    await database.$queryRaw`SELECT 1`;
  };
}

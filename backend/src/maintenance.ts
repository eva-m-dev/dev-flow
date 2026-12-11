import { pino } from "pino";
import { z } from "zod";
import { createDatabase } from "./config/database.ts";
import { removeExpiredRecords } from "./services/maintenance.service.ts";

const logger = pino();

async function main() {
  const url = z.url().refine((value) => ["postgres:", "postgresql:"].includes(new URL(value).protocol)).parse(process.env.DATABASE_URL);
  const database = createDatabase(url);
  try {
    const removed = await database.$transaction(removeExpiredRecords);
    logger.info({ removed }, "Expired records removed");
  } finally {
    await database.$disconnect();
  }
}

void main().catch((error: unknown) => {
  logger.error({ err: error }, "Expired record cleanup failed");
  process.exitCode = 1;
});

import { hash } from "bcrypt";
import { z } from "zod";
import { createDatabase } from "../src/config/database.ts";

async function seed() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Development seed must not run in production");
  }

  const config = z.object({
    DATABASE_URL: z.url(),
    SEED_EMAIL: z.email().transform((email) => email.toLowerCase()),
    SEED_PASSWORD: z.string().min(12).max(72),
  }).parse(process.env);
  const database = createDatabase(config.DATABASE_URL);

  try {
    const passwordHash = await hash(config.SEED_PASSWORD, 12);
    await database.$transaction(async (transaction) => {
      const owner = await transaction.user.upsert({
        where: { email: config.SEED_EMAIL },
        update: {},
        create: { email: config.SEED_EMAIL, name: "DevFlow Developer", passwordHash },
      });
      const project = await transaction.project.upsert({
        where: { id: "devflow-development-project" },
        update: {},
        create: {
          id: "devflow-development-project",
          name: "DevFlow development",
          description: "Local development seed data, not a production workspace.",
          status: "ACTIVE",
          createdById: owner.id,
        },
      });
      await transaction.projectMember.upsert({
        where: { projectId_userId: { projectId: project.id, userId: owner.id } },
        update: {},
        create: { projectId: project.id, userId: owner.id, role: "OWNER" },
      });
      await transaction.task.upsert({
        where: { id: "devflow-development-task" },
        update: {},
        create: {
          id: "devflow-development-task",
          title: "Explore your development workspace",
          description: "This is persistent seed data for upcoming project and task features.",
          status: "TODO",
          priority: "MEDIUM",
          projectId: project.id,
          createdById: owner.id,
          assigneeId: owner.id,
        },
      });
      await transaction.activityLog.upsert({
        where: { id: "devflow-development-activity" },
        update: {},
        create: {
          id: "devflow-development-activity",
          projectId: project.id,
          actorId: owner.id,
          action: "PROJECT_CREATED",
          metadata: { source: "development-seed" },
        },
      });
    });
    console.info("Development seed completed. Existing records were preserved.");
  } finally {
    await database.$disconnect();
  }
}

void seed().catch((error: unknown) => {
  console.error("Development seed failed", error);
  process.exitCode = 1;
});

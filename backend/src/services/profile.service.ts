import type { PrismaClient } from "@prisma/client";
import { publicUserSelect } from "../types/auth.ts";
import type { ProfileInput } from "../validators/profile.validators.ts";

export function createProfileService(database: PrismaClient) {
  return {
    update(userId: string, input: ProfileInput) {
      return database.user.update({ where: { id: userId }, data: input, select: publicUserSelect });
    },
    getPreferences(userId: string) {
      return database.user.findUniqueOrThrow({ where: { id: userId }, select: { taskAssignmentNotifications: true } });
    },
    updatePreferences(userId: string, taskAssignmentNotifications: boolean) {
      return database.user.update({
        where: { id: userId }, data: { taskAssignmentNotifications }, select: { taskAssignmentNotifications: true },
      });
    },
  };
}

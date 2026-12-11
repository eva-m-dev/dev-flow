import type { Prisma } from "@prisma/client";

export const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  avatarUrl: true,
  theme: true,
} satisfies Prisma.UserSelect;

export type PublicUser = Prisma.UserGetPayload<{ select: typeof publicUserSelect }>;

declare module "express-serve-static-core" {
  interface Request {
    authUser?: PublicUser;
  }
}

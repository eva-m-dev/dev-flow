import { z } from "zod";

export const themeSchema = z.strictObject({ theme: z.enum(["SYSTEM", "LIGHT", "DARK"]) });
export const emptyDashboardQuery = z.strictObject({});

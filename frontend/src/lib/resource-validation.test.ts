import { describe, expect, it } from "vitest";
import { apiDeadline, localDeadline, taskFormSchema } from "./resource-validation";

describe("resource form validation", () => {
  it("preserves an unchanged deadline's precision and supports clearing and local-time conversion", () => {
    const original = "2030-06-01T12:30:45.123Z";
    expect(apiDeadline(localDeadline(original), original)).toBe(original);
    expect(apiDeadline("", original)).toBeNull();
    const edited = "2030-06-02T09:15";
    expect(apiDeadline(edited, original)).toBe(new Date(edited).toISOString());
  });

  it("rejects missing task projects and invalid dates before API submission", () => {
    const input = { projectId: "", title: "Valid task", description: "", status: "TODO", priority: "MEDIUM", deadline: "not-a-date", assigneeId: "" };
    const parsed = taskFormSchema.safeParse(input);
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues.map(({ path }) => path[0])).toEqual(["projectId", "deadline"]);
  });
});

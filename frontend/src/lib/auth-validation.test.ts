import { describe, expect, it } from "vitest";
import { safeDestination } from "./auth-validation";

describe("post-login redirect validation", () => {
  it("preserves workspace destinations but rejects external URLs and protocol-relative paths", () => {
    expect(safeDestination("/projects")).toBe("/projects");
    expect(safeDestination("/projects/project-one")).toBe("/projects/project-one");
    expect(safeDestination("/projects/project-one/members/member-one")).toBe("/projects/project-one/members/member-one");
    expect(safeDestination("/projects/project-one/members/../../external")).toBe("/dashboard");
    expect(safeDestination("/tasks/task-one")).toBe("/tasks/task-one");
    expect(safeDestination("/projects/../../external")).toBe("/dashboard");
    expect(safeDestination("/tasks/task-one?next=https://attacker.example")).toBe("/dashboard");
    const invitation = `/invitations/accept?token=${"a".repeat(64)}`;
    expect(safeDestination(invitation)).toBe(invitation);
    expect(safeDestination(`${invitation}&next=https://attacker.example`)).toBe("/dashboard");
    expect(safeDestination("https://attacker.example")).toBe("/dashboard");
    expect(safeDestination("//attacker.example")).toBe("/dashboard");
    expect(safeDestination("/\\attacker.example")).toBe("/dashboard");
  });
});

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Home from "./page";

describe("foundation page", () => {
  it("clearly identifies unavailable functionality instead of displaying fake application data", () => {
    render(<Home />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Built for your next release.");
    expect(screen.getByText(/Project invitations, member roles, notifications, comments, and activity history are available/)).toBeVisible();
    expect(screen.getByText(/Board drag-and-drop persists optimistically with rollback on failure/)).toBeVisible();
    expect(screen.getByText(/The dashboard and appearance preferences use real account and project data/)).toBeVisible();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

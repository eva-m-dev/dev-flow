import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearCsrfToken } from "@/services/auth-api";
import { api } from "@/services/api";
import { json, mockFetch, renderWithStore, testTask, testUser } from "@/test/resources";
import { DashboardView } from "./dashboard-view";
import { ThemeSettings } from "@/features/settings/theme-settings";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("recharts", () => {
  const Container = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  const Empty = () => null;
  return { ResponsiveContainer: Container, BarChart: Container, Bar: Empty, CartesianGrid: Empty, Tooltip: Empty, XAxis: Empty, YAxis: Empty };
});

const overview = {
  totals: { totalProjects: 1, activeProjects: 1, openTasks: 2, completedTasks: 2, overdueTasks: 1 },
  upcoming: [{ id: "task-one", title: "Due soon", deadline: "2026-12-20T12:00:00Z", kind: "task", project: { id: "project-one", name: "Release" } }],
  activity: [{ id: "activity-one", action: "TASK_UPDATED", createdAt: "2026-12-15T12:00:00Z", actor: { name: "Alex" }, project: { id: "project-one", name: "Release" } }],
  projects: [{ id: "project-one", name: "Release", status: "ACTIVE", totalTasks: 4, completedTasks: 2 }],
};
beforeEach(clearCsrfToken);
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe("dashboard and appearance", () => {
  it("renders real overview and chart data, and refreshes both after task mutations", async () => {
    let overviewReads = 0;
    let analyticsReads = 0;
    mockFetch((url, request) => {
      if (url.pathname === "/api/dashboard/overview") { overviewReads++; return json({ data: overview }); }
      if (url.pathname === "/api/dashboard/analytics") { analyticsReads++; return json({ data: [{ date: "2026-12-15", completed: 2 }] }); }
      if (request.method === "PATCH") return json({ data: testTask });
      return json({ error: { code: "NOT_FOUND", message: "Not found" } }, 404);
    });
    const { store } = renderWithStore(<DashboardView />);
    expect(await screen.findByText("2/4 tasks · 50%")).toBeVisible();
    expect(screen.getByRole("progressbar", { name: "Release progress" })).toHaveAttribute("aria-valuenow", "50");
    expect(screen.getByRole("link", { name: "Due soon" })).toHaveAttribute("href", "/tasks/task-one");
    fireEvent.click(await screen.findByText("View chart data as a table"));
    expect(await screen.findByText("2026-12-15")).toBeVisible();
    await store.dispatch(api.endpoints.updateTask.initiate({ id: testTask.id, input: { status: "DONE" } })).unwrap();
    await waitFor(() => { expect(overviewReads).toBeGreaterThan(1); expect(analyticsReads).toBeGreaterThan(1); });
  });

  it("surfaces dashboard errors and retries without showing fabricated totals", async () => {
    let fail = true;
    mockFetch((url) => {
      if (url.pathname.endsWith("/analytics")) return json({ data: [] });
      return fail ? json({ error: { code: "UNAVAILABLE", message: "Dashboard unavailable." } }, 503) : json({ data: overview });
    });
    renderWithStore(<DashboardView />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Dashboard unavailable.");
    expect(screen.queryByText("Total projects")).not.toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Total projects")).toBeVisible();
  });

  it("keeps the saved theme unchanged on failure and updates the account after success", async () => {
    let fail = true;
    mockFetch(() => fail ? json({ error: { code: "UNAVAILABLE", message: "Cannot save theme." } }, 503) : json({ data: { ...testUser, theme: "DARK" } }));
    const { store } = renderWithStore(<ThemeSettings />);
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    fireEvent.click(screen.getByRole("button", { name: "Save appearance" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Cannot save theme.");
    expect(store.getState().profile.user?.theme).toBe("SYSTEM");
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Save appearance" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Theme preference saved.");
    expect(store.getState().profile.user?.theme).toBe("DARK");
    expect(screen.getByRole("button", { name: "Save appearance" })).toBeDisabled();
  });
});

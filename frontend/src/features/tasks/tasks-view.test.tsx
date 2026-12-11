import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Suspense } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearCsrfToken } from "@/services/auth-api";
import { json, mockFetch, page, renderWithStore, testProject, testTask, testUser } from "@/test/resources";
import { StoreProvider } from "@/store/store-provider";
import { AppShell } from "@/components/layout/app-shell";
import { TasksView } from "./tasks-view";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/tasks" }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
beforeEach(clearCsrfToken);
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe("live task workflows", () => {
  it("hydrates a deferred task page with the server-validated user without adding mismatched assignee options", async () => {
    mockFetch((url) => url.pathname === "/api/projects/options" ? json({ data: [testProject] }) : json(page([testTask])));
    const element = <StoreProvider initialUser={testUser}><AppShell user={testUser}><Suspense fallback={null}><TasksView /></Suspense></AppShell></StoreProvider>;
    const container = document.createElement("div");
    container.innerHTML = renderToString(element);
    document.body.append(container);
    expect(within(container).getByRole("option", { name: "Assigned to me" })).toHaveValue(testUser.id);
    const onRecoverableError = vi.fn();
    render(element, { container, hydrate: true, onRecoverableError });
    await screen.findByRole("link", { name: testTask.title });
    expect(onRecoverableError).not.toHaveBeenCalled();
  });

  it("combines project, status, priority, assignee and overdue filtering, and can reset an empty result", async () => {
    const requests: URL[] = [];
    mockFetch((url) => {
      if (url.pathname === "/api/projects/options") return json({ data: [testProject] });
      if (url.pathname === `/api/projects/${testProject.id}`) return json({ data: testProject });
      requests.push(url);
      return json(page(url.searchParams.get("overdue") ? [] : [testTask]));
    });
    renderWithStore(<TasksView />);
    await screen.findByRole("link", { name: testTask.title });
    fireEvent.change(screen.getByLabelText("Filter task project"), { target: { value: testProject.id } });
    fireEvent.change(screen.getByLabelText("Filter task status"), { target: { value: "IN_PROGRESS" } });
    fireEvent.change(screen.getByLabelText("Filter task priority"), { target: { value: "URGENT" } });
    fireEvent.change(screen.getByLabelText("Filter task assignee"), { target: { value: "unassigned" } });
    fireEvent.click(screen.getByLabelText("Overdue tasks only"));
    await screen.findByText("No matching tasks");
    const final = requests.at(-1)?.searchParams;
    expect(Object.fromEntries(final ?? [])).toMatchObject({ projectId: testProject.id, status: "IN_PROGRESS", priority: "URGENT", assigneeId: "unassigned", overdue: "true", page: "1" });
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByRole("link", { name: testTask.title })).toBeVisible();
  });

  it("creates a task with an eligible member, then edits and deletes it through API mutations", async () => {
    let task = { ...testTask };
    let removed = false;
    const writes: { method: string; body?: unknown }[] = [];
    mockFetch(async (url, request) => {
      if (url.pathname.startsWith("/api/projects")) return json({ data: testProject });
      if (request.method === "POST" || request.method === "PATCH") {
        const input = await request.json();
        writes.push({ method: request.method, body: input });
        task = { ...task, ...input };
        return json({ data: task }, request.method === "POST" ? 201 : 200);
      }
      if (request.method === "DELETE") { writes.push({ method: "DELETE" }); removed = true; return json({ data: { message: "Task deleted." } }); }
      return json(page(removed ? [] : [task]));
    });
    renderWithStore(<TasksView projectId={testProject.id} />);
    await screen.findByRole("link", { name: testTask.title });
    fireEvent.click(screen.getByRole("button", { name: "Create task" }));
    const creator = await screen.findByRole("dialog", { name: "Create task" });
    fireEvent.change(within(creator).getByLabelText("Task title"), { target: { value: "New task" } });
    await waitFor(() => expect(within(creator).getByLabelText("Task assignee")).toBeEnabled());
    fireEvent.change(within(creator).getByLabelText("Task assignee"), { target: { value: testProject.members[0]?.userId } });
    fireEvent.click(within(creator).getByRole("button", { name: "Create task" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/tasks/${testTask.id}`));
    expect(writes[0]).toEqual({ method: "POST", body: { projectId: testProject.id, title: "New task", description: "", status: "BACKLOG", priority: "MEDIUM", deadline: null, assigneeId: testProject.members[0]?.userId } });
    fireEvent.click(await screen.findByRole("button", { name: "Edit New task" }));
    const editor = await screen.findByRole("dialog", { name: "Edit task" });
    fireEvent.change(within(editor).getByLabelText("Task status"), { target: { value: "DONE" } });
    fireEvent.change(within(editor).getByLabelText("Task assignee"), { target: { value: "" } });
    fireEvent.click(within(editor).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await within(await screen.findByRole("article")).findByText("Done");
    expect(writes[1]?.body).toMatchObject({ status: "DONE", assigneeId: null, deadline: null });
    expect(writes[1]?.body).not.toHaveProperty("projectId");
    fireEvent.click(screen.getByRole("button", { name: "Delete New task" }));
    const confirmation = await screen.findByRole("alertdialog");
    fireEvent.click(within(confirmation).getByRole("button", { name: "Delete permanently" }));
    expect(await screen.findByText("No tasks yet")).toBeVisible();
  });

  it("shows task errors instead of fabricated empty data and retries successfully", async () => {
    let fail = true;
    mockFetch((url) => url.pathname === "/api/projects/options" ? json({ data: [] }) : fail ? json({ error: { code: "UNAVAILABLE", message: "Tasks are unavailable." } }, 503) : json(page([])));
    renderWithStore(<TasksView />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Tasks are unavailable.");
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No tasks yet")).toBeVisible();
  });
});

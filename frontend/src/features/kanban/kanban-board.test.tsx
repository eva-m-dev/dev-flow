import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearCsrfToken } from "@/services/auth-api";
import { json, mockFetch, renderWithStore, testProject, testTask } from "@/test/resources";
import { TasksView } from "@/features/tasks/tasks-view";
import type { Task } from "@/types/resources";

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
beforeEach(clearCsrfToken);
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

function projectResponse(url: URL) {
  if (url.pathname === "/api/projects/options") return json({ data: [testProject] });
  if (url.pathname === `/api/projects/${testProject.id}`) return json({ data: testProject });
}

describe("Kanban interactions", () => {
  it("moves immediately, blocks overlapping moves, and rolls back visibly when persistence fails", async () => {
    let finish!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => { finish = resolve; });
    let writes = 0;
    mockFetch((url, request) => {
      const project = projectResponse(url);
      if (project) return project;
      if (request.method === "PATCH") { writes += 1; return pending; }
      return json({ data: [testTask] });
    });
    renderWithStore(<TasksView initialView="board" />);
    const todo = await screen.findByRole("region", { name: "Todo column" });
    expect(within(todo).getByRole("article", { name: testTask.title })).toBeVisible();
    fireEvent.change(screen.getByRole("combobox", { name: `Move ${testTask.title}` }), { target: { value: "IN_PROGRESS" } });
    const progress = screen.getByRole("region", { name: "In Progress column" });
    expect(within(progress).getByRole("article", { name: testTask.title })).toBeVisible();
    expect(within(todo).queryByRole("article")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Filter task status")).toBeDisabled();
    expect(screen.getByRole("button", { name: `Drag ${testTask.title}` })).toBeDisabled();
    fireEvent.change(screen.getByRole("combobox", { name: `Move ${testTask.title}` }), { target: { value: "DONE" } });
    await waitFor(() => expect(writes).toBe(1));
    finish(json({ error: { code: "UNAVAILABLE", message: "Server is unavailable." } }, 503));
    expect(await screen.findByRole("alert")).toHaveTextContent("Server is unavailable.");
    await waitFor(() => expect(within(todo).getByRole("article", { name: testTask.title })).toBeVisible());
    expect(within(progress).queryByRole("article")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: `Drag ${testTask.title}` })).toBeEnabled());
  });

  it("creates in a chosen column and edits without leaving the board", async () => {
    let tasks: Task[] = [testTask];
    const writes: unknown[] = [];
    mockFetch(async (url, request) => {
      const project = projectResponse(url);
      if (project) return project;
      if (request.method === "POST") {
        const input = await request.json(); writes.push(input);
        const created = { ...testTask, ...input, id: "new-board-task" };
        tasks.push(created);
        return json({ data: created }, 201);
      }
      if (request.method === "PATCH") {
        const input = await request.json(); writes.push(input);
        tasks = tasks.map((task) => task.id === "new-board-task" ? { ...task, ...input } : task);
        return json({ data: tasks.find((task) => task.id === "new-board-task") });
      }
      return json({ data: tasks });
    });
    renderWithStore(<TasksView initialView="board" projectId={testProject.id} />);
    await screen.findByRole("region", { name: "In Review column" });
    fireEvent.click(screen.getByRole("button", { name: "Add task to In Review" }));
    const editor = await screen.findByRole("dialog", { name: "Create task" });
    expect(within(editor).getByLabelText("Task status")).toHaveValue("IN_REVIEW");
    fireEvent.change(within(editor).getByLabelText("Task title"), { target: { value: "Review the board" } });
    await waitFor(() => expect(within(editor).getByRole("button", { name: "Create task" })).toBeEnabled());
    fireEvent.click(within(editor).getByRole("button", { name: "Create task" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await within(screen.getByRole("region", { name: "In Review column" })).findByRole("article", { name: "Review the board" })).toBeVisible();
    expect(writes[0]).toMatchObject({ projectId: testProject.id, status: "IN_REVIEW", title: "Review the board" });
    expect(router.push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Edit Review the board" }));
    const edit = await screen.findByRole("dialog", { name: "Edit task" });
    fireEvent.change(within(edit).getByLabelText("Task status"), { target: { value: "DONE" } });
    fireEvent.click(within(edit).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await within(screen.getByRole("region", { name: "Done column" })).findByRole("article", { name: "Review the board" })).toBeVisible();
  });

  it("loads all columns, retries errors and sends filters without pagination", async () => {
    let fail = true;
    const requests: URL[] = [];
    mockFetch((url) => {
      const project = projectResponse(url);
      if (project) return project;
      requests.push(url);
      return fail ? json({ error: { code: "UNAVAILABLE", message: "Board unavailable." } }, 503) : json({ data: url.searchParams.get("q") ? [] : [testTask] });
    });
    renderWithStore(<TasksView initialView="board" />);
    expect(screen.getByRole("status", { name: "Loading board" })).toBeVisible();
    expect(await screen.findByRole("alert")).toHaveTextContent("Board unavailable.");
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("region", { name: "Todo column" });
    expect(screen.getAllByRole("region", { name: / column$/ })).toHaveLength(5);
    fireEvent.change(screen.getByLabelText("Filter task priority"), { target: { value: "URGENT" } });
    fireEvent.change(screen.getByLabelText("Filter task status"), { target: { value: "IN_PROGRESS" } });
    fireEvent.change(screen.getByLabelText("Search tasks"), { target: { value: "missing" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(screen.queryByRole("article")).not.toBeInTheDocument());
    const query = requests.at(-1)?.searchParams;
    expect(Object.fromEntries(query ?? [])).toMatchObject({ q: "missing", priority: "URGENT", status: "IN_PROGRESS" });
    expect(query?.has("page")).toBe(false);
    expect(query?.has("pageSize")).toBe(false);
    await waitFor(() => expect(screen.getAllByText("No matching tasks")).toHaveLength(5));
    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(await screen.findByRole("article", { name: testTask.title })).toBeVisible();
  });

  it("supports keyboard dragging between columns and cancels without an API write", async () => {
    const columns = ["Backlog column", "Todo column", "In Progress column", "In Review column", "Done column"];
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const section = this.closest("section[aria-label$=' column']");
      const index = columns.indexOf(section?.getAttribute("aria-label") ?? "");
      if (index !== -1) return new DOMRect(index * 300 + (this === section ? 0 : 12), this === section ? 0 : 64, this === section ? 280 : 256, this === section ? 500 : 190);
      if (this.matches("article[aria-label]")) return new DOMRect(312, 64, 256, 190);
      return new DOMRect(0, 0, 1024, 768);
    });
    let task = { ...testTask };
    const writes: unknown[] = [];
    mockFetch(async (url, request) => {
      const project = projectResponse(url);
      if (project) return project;
      if (request.method === "PATCH") { const input = await request.json(); writes.push(input); task = { ...task, ...input }; return json({ data: task }); }
      return json({ data: [task] });
    });
    renderWithStore(<TasksView initialView="board" />);
    const handle = await screen.findByRole("button", { name: `Drag ${task.title}` });
    await waitFor(() => expect(handle).toBeEnabled());
    handle.focus();
    fireEvent.keyDown(handle, { code: "Space", key: " " });
    const article = screen.getByRole("article", { name: task.title });
    await waitFor(() => expect(article.className).toContain("opacity-30"));
    fireEvent.keyDown(document, { code: "ArrowRight", key: "ArrowRight" });
    await waitFor(() => expect(article.className).toContain("opacity-30"));
    fireEvent.keyDown(document, { code: "Space", key: " " });
    await waitFor(() => expect(writes).toEqual([{ status: "IN_PROGRESS" }]));
    await within(screen.getByRole("region", { name: "In Progress column" })).findByRole("article", { name: task.title });
    const nextHandle = screen.getByRole("button", { name: `Drag ${task.title}` });
    await waitFor(() => expect(nextHandle).toBeEnabled());
    const nextArticle = screen.getByRole("article", { name: task.title });
    nextHandle.focus();
    fireEvent.keyDown(nextHandle, { code: "Space", key: " " });
    await waitFor(() => expect(nextArticle.className).toContain("opacity-30"));
    fireEvent.keyDown(document, { code: "Escape", key: "Escape" });
    await waitFor(() => expect(nextArticle.className).not.toContain("opacity-30"));
    expect(writes).toHaveLength(1);
  });
});

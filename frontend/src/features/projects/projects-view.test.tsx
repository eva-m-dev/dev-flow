import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearCsrfToken } from "@/services/auth-api";
import { json, mockFetch, page, renderWithStore, testProject } from "@/test/resources";
import { ProjectsView } from "./projects-view";

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
beforeEach(clearCsrfToken);
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe("live project workflows", () => {
  it("renders loading, paginated results, and filtered empty states with real query parameters", async () => {
    const requests: URL[] = [];
    mockFetch((url) => {
      requests.push(url);
      return json(page(url.searchParams.get("q") ? [] : [testProject], Number(url.searchParams.get("page")), url.searchParams.get("q") ? 0 : 13));
    });
    renderWithStore(<ProjectsView />);
    expect(screen.getByRole("status", { name: "Loading projects" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: testProject.name })).toHaveAttribute("href", `/projects/${testProject.id}`);
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(screen.getByText("Page 2 of 2")).toBeVisible());
    fireEvent.change(screen.getByLabelText("Search projects"), { target: { value: "missing" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByText("No matching projects")).toBeVisible();
    expect(requests.at(-1)?.searchParams.get("q")).toBe("missing");
    expect(requests.at(-1)?.searchParams.get("page")).toBe("1");
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByRole("link", { name: testProject.name })).toBeVisible();
  });

  it("validates project creation and sends a credentialed CSRF mutation before navigating to its detail", async () => {
    const writes: unknown[] = [];
    mockFetch(async (url, request) => {
      if (request.method === "POST") {
        expect(request.credentials).toBe("include");
        expect(request.headers.get("X-CSRF-Token")).toBe("a".repeat(64));
        writes.push(await request.json());
        return json({ data: { ...testProject, name: "New project" } }, 201);
      }
      return json(page([]));
    });
    renderWithStore(<ProjectsView />);
    await screen.findByText("No projects yet");
    fireEvent.click(screen.getByRole("button", { name: "Create project" }));
    const dialog = await screen.findByRole("dialog", { name: "Create project" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create project" }));
    expect(await within(dialog).findByText("Enter at least 2 characters")).toBeVisible();
    expect(writes).toHaveLength(0);
    fireEvent.change(within(dialog).getByLabelText("Project name"), { target: { value: " New project " } });
    fireEvent.change(within(dialog).getByLabelText("Project status"), { target: { value: "ACTIVE" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create project" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/projects/${testProject.id}`));
    expect(writes).toEqual([{ name: "New project", description: "", status: "ACTIVE", deadline: null }]);
  });

  it("shows server errors, retries, and gates project actions by the returned role", async () => {
    let fail = true;
    mockFetch(() => fail ? json({ error: { code: "DATABASE_UNAVAILABLE", message: "Database is unavailable" } }, 503) : json(page([{ ...testProject, currentRole: "MEMBER" }])));
    renderWithStore(<ProjectsView />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Database is unavailable");
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("link", { name: testProject.name });
    expect(screen.queryByRole("button", { name: `Edit ${testProject.name}` })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: `Delete ${testProject.name}` })).not.toBeInTheDocument();
  });

  it("edits and archives persistently, and keeps a failed permanent-delete confirmation open for retry", async () => {
    let project = { ...testProject };
    let removed = false;
    let failDelete = true;
    const writes: { method: string; body?: unknown }[] = [];
    mockFetch(async (_url, request) => {
      if (request.method === "PATCH") {
        const input = await request.json();
        writes.push({ method: "PATCH", body: input });
        project = { ...project, ...input };
        return json({ data: project });
      }
      if (request.method === "DELETE") {
        writes.push({ method: "DELETE" });
        if (failDelete) return json({ error: { code: "CONFLICT", message: "Refresh and try again." } }, 409);
        removed = true;
        return json({ data: { message: "Project deleted." } });
      }
      return json(page(removed ? [] : [project]));
    });
    renderWithStore(<ProjectsView />);
    fireEvent.click(await screen.findByRole("button", { name: `Edit ${testProject.name}` }));
    const editor = await screen.findByRole("dialog", { name: "Edit project" });
    fireEvent.change(within(editor).getByLabelText("Project name"), { target: { value: "Updated project" } });
    fireEvent.click(within(editor).getByRole("button", { name: "Save changes" }));
    await screen.findByRole("link", { name: "Updated project" });
    fireEvent.click(screen.getByRole("button", { name: "Archive" }));
    await within(screen.getByRole("article")).findByText("Archived");
    await waitFor(() => expect(screen.getByRole("button", { name: "Delete Updated project" })).toBeEnabled());
    expect(writes[1]).toEqual({ method: "PATCH", body: { status: "ARCHIVED" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete Updated project" }));
    const confirmation = await screen.findByRole("alertdialog");
    fireEvent.click(within(confirmation).getByRole("button", { name: "Delete permanently" }));
    expect(await within(confirmation).findByRole("alert")).toHaveTextContent("Refresh and try again.");
    expect(confirmation).toBeVisible();
    failDelete = false;
    const retry = await within(confirmation).findByRole("button", { name: "Delete permanently" });
    await waitFor(() => expect(retry).toBeEnabled());
    fireEvent.click(retry);
    expect(await screen.findByText("No projects yet")).toBeVisible();
    expect(writes.filter(({ method }) => method === "DELETE")).toHaveLength(2);
  });
});

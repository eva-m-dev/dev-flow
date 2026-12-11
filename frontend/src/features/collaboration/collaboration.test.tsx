import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearCsrfToken } from "@/services/auth-api";
import { json, mockFetch, renderWithStore, testProject, testUser } from "@/test/resources";
import { ProjectMembers } from "./project-members";
import { TaskComments } from "./task-comments";
import { AcceptInvitation } from "./accept-invitation";
import { MemberProfileView } from "./member-profile-view";
import { NotificationsView } from "./notifications-view";
import { sessionEstablished } from "@/store/session-actions";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
beforeEach(clearCsrfToken);
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe("collaboration workflows", () => {
  it("links to a project-scoped profile and handles loading and unavailable members", async () => {
    renderWithStore(<ProjectMembers project={testProject} />);
    expect(screen.getByRole("link", { name: testUser.name })).toHaveAttribute("href", "/projects/project-one/members/membership");
    mockFetch(() => json({ data: { ...testProject.members[0], createdAt: "2026-01-01T12:00:00Z" } }));
    const profile = renderWithStore(<MemberProfileView projectId="project-one" memberId="membership" />);
    expect(screen.getByRole("status", { name: "Loading member profile" })).toBeVisible();
    expect(await screen.findByRole("heading", { name: testUser.name })).toBeVisible();
    expect(screen.getByText("Joined project")).toBeVisible();
    profile.unmount();
    mockFetch(() => json({ error: { code: "MEMBER_NOT_FOUND", message: "Member not found." } }, 404));
    renderWithStore(<MemberProfileView projectId="project-one" memberId="missing" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Member not found.");
  });

  it("requests unread notifications from the server and resets the UI filter on account changes", async () => {
    const filters: string[] = [];
    mockFetch((url) => {
      filters.push(url.searchParams.get("unreadOnly") ?? "");
      return json({ data: { items: [], unreadCount: 0, meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 } } });
    });
    const { store } = renderWithStore(<NotificationsView />);
    expect(await screen.findByText("No notifications yet.")).toBeVisible();
    fireEvent.change(screen.getByRole("combobox", { name: "Notification filter" }), { target: { value: "unread" } });
    expect(await screen.findByText("No unread notifications.")).toBeVisible();
    expect(filters).toEqual(["false", "true"]);
    expect(store.getState().notificationUi.filter).toBe("unread");
    store.dispatch(sessionEstablished({ ...testUser, id: "another-user" }));
    expect(store.getState().notificationUi.filter).toBe("all");
  });

  it("keeps the first page when the filter changes while marking the last unread item", async () => {
    let finishMark: (response: Response) => void = () => { throw new Error("Mark request was not started"); };
    const marking = new Promise<Response>((resolve) => { finishMark = resolve; });
    const requests: string[] = [];
    mockFetch((url, request) => {
      if (request.method === "PATCH") return marking;
      const filter = url.searchParams.get("unreadOnly");
      const page = Number(url.searchParams.get("page"));
      requests.push(`${filter}:${page}`);
      const items = filter === "true" ? [{ id: `notice-${page}`, title: `Notice ${page}`, message: "Assigned", type: "TASK_ASSIGNED", taskId: null, readAt: null, createdAt: "2026-01-01T00:00:00Z" }] : [];
      return json({ data: { items, unreadCount: 3, meta: { page, pageSize: 1, total: filter === "true" ? 3 : 0, totalPages: filter === "true" ? 3 : 0 } } });
    });
    renderWithStore(<NotificationsView />);
    await screen.findByText("No notifications yet.");
    fireEvent.change(screen.getByRole("combobox", { name: "Notification filter" }), { target: { value: "unread" } });
    await screen.findByText("Notice 1");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("Notice 2");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("Notice 3");
    fireEvent.click(screen.getByRole("button", { name: "Mark as read" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Notification filter" }), { target: { value: "all" } });
    await screen.findByText("No notifications yet.");
    await act(async () => { finishMark(json({ data: { message: "Marked read." } })); await marking; });
    await waitFor(() => expect(requests.filter((entry) => entry === "false:1").length).toBeGreaterThan(1));
    expect(requests).not.toContain("false:2");
  });

  it("sends a role-scoped invitation and surfaces email delivery failures", async () => {
    let fail = true;
    const sent: unknown[] = [];
    mockFetch(async (_url, request) => {
      sent.push(await request.json());
      return fail ? json({ error: { code: "EMAIL_UNAVAILABLE", message: "Email unavailable." } }, 503) : json({ data: { message: "Invitation sent." } }, 201);
    });
    renderWithStore(<ProjectMembers project={testProject} />);
    fireEvent.change(screen.getByLabelText("Invite by email"), { target: { value: "dev@example.test" } });
    fireEvent.change(screen.getByLabelText("Invitation role"), { target: { value: "ADMIN" } });
    fireEvent.click(screen.getByRole("button", { name: "Send invitation" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Email unavailable.");
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Send invitation" }));
    await waitFor(() => expect(screen.getByLabelText("Invite by email")).toHaveValue(""));
    expect(sent).toEqual([{ email: "dev@example.test", role: "ADMIN" }, { email: "dev@example.test", role: "ADMIN" }]);
  });

  it("posts a comment and displays the persisted response", async () => {
    let comments: object[] = [];
    mockFetch(async (_url, request) => {
      if (request.method === "POST") {
        const { content } = await request.json() as { content: string };
        comments = [{ id: "c1", content, author: testUser, createdAt: "2026-01-01T00:00:00Z" }];
        return json({ data: comments[0] }, 201);
      }
      return json({ data: comments });
    });
    renderWithStore(<TaskComments taskId="task" projectId="project" />);
    expect(await screen.findByText("No comments yet.")).toBeVisible();
    fireEvent.change(screen.getByLabelText("Add a comment"), { target: { value: "Useful note" } });
    fireEvent.click(screen.getByRole("button", { name: "Post comment" }));
    expect(await screen.findByText("Useful note")).toBeVisible();
  });

  it("does not accept an invalid link and sends a valid token only on confirmation", async () => {
    const requests: string[] = [];
    mockFetch(async (_url, request) => {
      requests.push((await request.json() as { token: string }).token);
      return json({ data: { projectId: "project-one" } });
    });
    const { unmount } = renderWithStore(<AcceptInvitation token="invalid" />);
    expect(screen.getByRole("alert")).toHaveTextContent("invalid");
    unmount();
    renderWithStore(<AcceptInvitation token={"a".repeat(64)} />);
    expect(requests).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Accept invitation" }));
    expect(await screen.findByRole("link", { name: "Open project" })).toHaveAttribute("href", "/projects/project-one");
    expect(requests).toEqual(["a".repeat(64)]);
  });
});

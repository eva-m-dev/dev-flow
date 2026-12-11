import { render } from "@testing-library/react";
import { Provider } from "react-redux";
import { vi } from "vitest";
import { makeStore } from "@/store/store";
import { sessionEstablished } from "@/store/session-actions";
import type { ProjectDetail, Task } from "@/types/resources";

export const testUser = { id: "user", name: "Alex Morgan", email: "alex@example.test", avatarUrl: null, theme: "SYSTEM" as const };
export const testProject: ProjectDetail = {
  id: "project-one", name: "DevFlow release", description: "Build persistent workflows.", status: "ACTIVE", deadline: null,
  createdById: testUser.id, createdAt: "2026-01-01T12:00:00.000Z", updatedAt: "2026-01-01T12:00:00.000Z", currentRole: "OWNER",
  _count: { tasks: 1, members: 1 },
  members: [{ id: "membership", userId: testUser.id, role: "OWNER", user: testUser }],
};
export const testTask: Task = {
  id: "task-one", title: "Implement CRUD", description: "Connect the API.", projectId: testProject.id, project: testProject,
  status: "TODO", priority: "HIGH", deadline: null, completedAt: null, assigneeId: testUser.id, assignee: testUser, createdById: testUser.id,
  createdAt: "2026-01-01T12:00:00.000Z", updatedAt: "2026-01-01T12:00:00.000Z",
};
export function page<T>(data: T[], pageNumber = 1, total = data.length) {
  return { data, meta: { page: pageNumber, pageSize: 12, total, totalPages: Math.ceil(total / 12) } };
}
export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
export function mockFetch(handler: (url: URL, request: Request) => Response | Promise<Response>) {
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(new URL(String(input), window.location.origin), init);
    const url = new URL(request.url);
    if (url.pathname === "/api/auth/csrf") return json({ data: { token: "a".repeat(64) } });
    return handler(url, request);
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
export function renderWithStore(element: React.ReactNode) {
  const store = makeStore();
  store.dispatch(sessionEstablished(testUser));
  return { ...render(<Provider store={store}>{element}</Provider>), store };
}

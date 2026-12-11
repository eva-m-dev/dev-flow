import { waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/services/api";
import { clearCsrfToken } from "@/services/auth-api";
import { makeStore } from "@/store/store";
import { json, mockFetch, testTask, testUser } from "@/test/resources";
import type { TaskBoardQuery } from "@/types/resources";

beforeEach(clearCsrfToken);
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
function deferredResponse() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => { resolve = done; });
  return { promise, resolve };
}

async function cachedBoard() {
  const store = makeStore(testUser);
  const task = { ...testTask, deadline: "2020-01-01T12:00:00.000Z" };
  const queries: TaskBoardQuery[] = [{}, { status: "TODO" }, { status: "DONE" }, { overdue: true }];
  for (const query of queries) await store.dispatch(api.util.upsertQueryData("boardTasks", query, query.status === "DONE" ? [] : [task]));
  await store.dispatch(api.util.upsertQueryData("task", task.id, task));
  const subscriptions = queries.map((query) => store.dispatch(api.endpoints.boardTasks.initiate(query)));
  const detail = store.dispatch(api.endpoints.task.initiate(task.id));
  await Promise.all([...subscriptions, detail]);
  return { store, task, queries, cleanup: () => { subscriptions.forEach((subscription) => subscription.unsubscribe()); detail.unsubscribe(); store.dispatch(api.util.resetApiState()); } };
}

describe("optimistic Kanban cache", () => {
  it("moves all matching cached boards immediately, updates completion, and reconciles the exact server result", async () => {
    const { store, task, cleanup } = await cachedBoard();
    const response = deferredResponse();
    const saved = { ...task, status: "DONE" as const, completedAt: "2030-01-01T12:30:45.000Z", updatedAt: "2030-01-01T12:30:45.000Z" };
    let body: unknown;
    mockFetch(async (url, request) => {
      if (request.method === "PATCH") {
        body = await request.json();
        expect(request.credentials).toBe("include");
        expect(request.headers.get("X-CSRF-Token")).toBe("a".repeat(64));
        return response.promise;
      }
      if (url.pathname === `/api/tasks/${task.id}`) return json({ data: saved });
      return json({ data: url.searchParams.get("status") === "TODO" || url.searchParams.get("overdue") ? [] : [saved] });
    });
    const operation = store.dispatch(api.endpoints.moveTask.initiate({ task, status: "DONE" }));
    expect(api.endpoints.boardTasks.select({})(store.getState()).data?.[0]?.status).toBe("DONE");
    expect(api.endpoints.boardTasks.select({ status: "TODO" })(store.getState()).data).toEqual([]);
    expect(api.endpoints.boardTasks.select({ status: "DONE" })(store.getState()).data?.[0]?.id).toBe(task.id);
    expect(api.endpoints.boardTasks.select({ overdue: true })(store.getState()).data).toEqual([]);
    expect(api.endpoints.task.select(task.id)(store.getState()).data?.completedAt).not.toBeNull();
    await waitFor(() => expect(body).toEqual({ status: "DONE" }));
    response.resolve(json({ data: saved }));
    await operation.unwrap();
    await waitFor(() => expect(api.endpoints.task.select(task.id)(store.getState()).data?.completedAt).toBe(saved.completedAt));
    cleanup();
  });

  it("rolls back every optimistic cache before a delayed refetch can return, including status-filter removal", async () => {
    const { store, task, queries, cleanup } = await cachedBoard();
    const response = deferredResponse();
    const reads: { response: ReturnType<typeof deferredResponse>; url: URL }[] = [];
    mockFetch((url, request) => {
      if (request.method === "PATCH") return response.promise;
      const next = deferredResponse(); reads.push({ response: next, url }); return next.promise;
    });
    const operation = store.dispatch(api.endpoints.moveTask.initiate({ task, status: "DONE" }));
    expect(api.endpoints.boardTasks.select({ status: "TODO" })(store.getState()).data).toEqual([]);
    response.resolve(json({ error: { code: "FORBIDDEN", message: "Move rejected." } }, 403));
    await expect(operation.unwrap()).rejects.toMatchObject({ status: 403 });
    await waitFor(() => expect(api.endpoints.boardTasks.select({})(store.getState()).data).toEqual([task]));
    for (const query of queries) expect(api.endpoints.boardTasks.select(query)(store.getState()).data).toEqual(query.status === "DONE" ? [] : [task]);
    expect(api.endpoints.task.select(task.id)(store.getState()).data).toEqual(task);
    await waitFor(() => expect(reads).toHaveLength(5));
    for (const { response, url } of reads) response.resolve(json({ data: url.pathname === `/api/tasks/${task.id}` ? task : url.searchParams.get("status") === "DONE" ? [] : [task] }));
    cleanup();
  });

  it("does not apply inverse array patches over a newer reordered server snapshot", async () => {
    const { store, task, cleanup } = await cachedBoard();
    const response = deferredResponse();
    const other = { ...task, id: "other-task", title: "Another task" };
    const newer = { ...task, title: "Changed elsewhere", status: "IN_REVIEW" as const };
    const reads: { response: ReturnType<typeof deferredResponse>; url: URL }[] = [];
    mockFetch((url, request) => {
      if (request.method === "PATCH") return response.promise;
      const next = deferredResponse(); reads.push({ response: next, url }); return next.promise;
    });
    const operation = store.dispatch(api.endpoints.moveTask.initiate({ task, status: "DONE" }));
    await store.dispatch(api.util.upsertQueryData("boardTasks", {}, [other, newer]));
    response.resolve(json({ error: { code: "UNAVAILABLE", message: "Unable to move." } }, 503));
    await expect(operation.unwrap()).rejects.toMatchObject({ status: 503 });
    await waitFor(() => expect(api.endpoints.boardTasks.select({})(store.getState()).data).toEqual([other, newer]));
    expect(api.endpoints.boardTasks.select({})(store.getState()).data?.[0]?.status).toBe("TODO");
    await waitFor(() => expect(reads).toHaveLength(5));
    for (const { response, url } of reads) response.resolve(json({ data: url.pathname === `/api/tasks/${task.id}` ? newer : [other, newer] }));
    cleanup();
  });
});

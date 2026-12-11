import { waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/services/api";
import { authenticationApi } from "@/services/authentication-api";
import { ApiClientError, authApi, clearCsrfToken } from "@/services/auth-api";
import * as transport from "@/services/auth-api";
import { json, mockFetch, page, testProject, testUser } from "@/test/resources";
import { makeStore } from "./store";
import { sessionCleared, sessionEstablished } from "./session-actions";

beforeEach(clearCsrfToken);
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const query = { page: 1, pageSize: 12 };

describe("Redux session and RTK Query cache", () => {
  it("creates independent stores and clears private data on account change and logout", async () => {
    const first = makeStore();
    const second = makeStore();
    first.dispatch(sessionEstablished(testUser));
    await first.dispatch(api.util.upsertQueryData("projects", query, page([testProject])));
    expect(api.endpoints.projects.select(query)(first.getState()).data?.data).toHaveLength(1);
    expect(second.getState().auth.userId).toBeNull();
    expect(second.getState().api.queries).toEqual({});
    first.dispatch(sessionEstablished({ ...testUser, id: "different-user" }));
    expect(first.getState().api.queries).toEqual({});
    expect(first.getState().profile.user?.id).toBe("different-user");
    await first.dispatch(api.util.upsertQueryData("projects", query, page([testProject])));
    first.dispatch(sessionCleared());
    expect(first.getState().api.queries).toEqual({});
    expect(first.getState().profile.user).toBeNull();
  });

  it("invalidates subscribed project pages after a successful mutation", async () => {
    const store = makeStore();
    store.dispatch(sessionEstablished(testUser));
    let reads = 0;
    mockFetch((_url, request) => {
      if (request.method === "POST") return json({ data: testProject }, 201);
      reads += 1;
      return json(page(reads > 1 ? [testProject] : []));
    });
    const subscription = store.dispatch(api.endpoints.projects.initiate(query));
    await subscription.unwrap();
    expect(reads).toBe(1);
    await store.dispatch(api.endpoints.createProject.initiate({ name: "New project", description: "", status: "ACTIVE", deadline: null })).unwrap();
    await waitFor(() => expect(api.endpoints.projects.select(query)(store.getState()).data?.data).toHaveLength(1));
    expect(reads).toBe(2);
    subscription.unsubscribe();
    store.dispatch(api.util.resetApiState());
  });

  it("retains authentication and cache on failed logout, but clears both without losing the successful auth mutation result", async () => {
    const store = makeStore();
    store.dispatch(sessionEstablished(testUser));
    await store.dispatch(api.util.upsertQueryData("projects", query, page([testProject])));
    const logout = vi.spyOn(authApi, "logout").mockRejectedValue(new ApiClientError(503, "UNAVAILABLE", "Server is unavailable."));
    await expect(store.dispatch(authenticationApi.endpoints.logout.initiate()).unwrap()).rejects.toMatchObject({ status: 503 });
    expect(store.getState().auth.status).toBe("authenticated");
    expect(api.endpoints.projects.select(query)(store.getState()).data?.data).toHaveLength(1);
    logout.mockResolvedValue({ message: "Signed out." });
    await expect(store.dispatch(authenticationApi.endpoints.logout.initiate()).unwrap()).resolves.toEqual({ message: "Signed out." });
    expect(store.getState().auth.status).toBe("anonymous");
    expect(store.getState().api.queries).toEqual({});
  });

  it("retries protected requests once after recovery but never refreshes bad login credentials", async () => {
    const store = makeStore();
    store.dispatch(sessionEstablished(testUser));
    let reads = 0;
    mockFetch(() => ++reads === 1 ? json({ error: { code: "UNAUTHENTICATED", message: "Session expired." } }, 401) : json(page([testProject])));
    const recovery = vi.spyOn(transport, "recoverSession").mockResolvedValue({ user: testUser });
    await expect(store.dispatch(api.endpoints.projects.initiate(query)).unwrap()).resolves.toMatchObject({ data: [testProject] });
    expect(recovery).toHaveBeenCalledTimes(1);
    vi.spyOn(authApi, "login").mockRejectedValue(new ApiClientError(401, "INVALID_CREDENTIALS", "Email or password is incorrect."));
    await expect(store.dispatch(authenticationApi.endpoints.login.initiate({ email: testUser.email, password: "incorrect-password" })).unwrap()).rejects.toMatchObject({ status: 401 });
    expect(recovery).toHaveBeenCalledTimes(1);
    store.dispatch(api.util.resetApiState());
  });

  it("surfaces recovery outages without clearing a valid profile or private cache", async () => {
    const store = makeStore();
    store.dispatch(sessionEstablished(testUser));
    mockFetch(() => json({ error: { code: "UNAUTHENTICATED", message: "Session expired." } }, 401));
    vi.spyOn(transport, "recoverSession").mockRejectedValue(new ApiClientError(503, "UNAVAILABLE", "Recovery is unavailable."));
    await expect(store.dispatch(api.endpoints.projects.initiate(query)).unwrap()).rejects.toMatchObject({ status: 503 });
    expect(store.getState().auth.status).toBe("authenticated");
    expect(store.getState().profile.user?.id).toBe(testUser.id);
    store.dispatch(api.util.resetApiState());
  });

  it("rejects an expired-session mutation rather than resetting its result into a false success", async () => {
    const store = makeStore();
    store.dispatch(sessionEstablished(testUser));
    mockFetch(() => json({ error: { code: "UNAUTHENTICATED", message: "Session expired." } }, 401));
    vi.spyOn(transport, "recoverSession").mockRejectedValue(new ApiClientError(401, "UNAUTHENTICATED", "Sign in again."));
    await expect(store.dispatch(api.endpoints.createProject.initiate({ name: "New project", description: "", status: "PLANNING", deadline: null })).unwrap()).rejects.toMatchObject({ status: 401 });
    expect(store.getState().auth.status).toBe("anonymous");
    expect(store.getState().profile.user).toBeNull();
    store.dispatch(api.util.resetApiState());
  });

  it("reacquires a rejected CSRF token once and returns the actual mutation result", async () => {
    const store = makeStore();
    store.dispatch(sessionEstablished(testUser));
    let writes = 0;
    const fetch = mockFetch(() => ++writes === 1 ? json({ error: { code: "CSRF_FAILED", message: "Invalid CSRF token." } }, 403) : json({ data: testProject }, 201));
    await expect(store.dispatch(api.endpoints.createProject.initiate({ name: "New project", description: "", status: "PLANNING", deadline: null })).unwrap()).resolves.toMatchObject({ id: testProject.id });
    expect(writes).toBe(2);
    expect(fetch.mock.calls.filter(([input]) => typeof input === "string" && input.endsWith("/auth/csrf"))).toHaveLength(2);
    store.dispatch(api.util.resetApiState());
  });

  it("does not replay a pending mutation when recovery detects a different account", async () => {
    const store = makeStore();
    store.dispatch(sessionEstablished(testUser));
    let writes = 0;
    mockFetch(() => { writes += 1; return json({ error: { code: "UNAUTHENTICATED", message: "Session expired." } }, 401); });
    vi.spyOn(transport, "recoverSession").mockResolvedValue({ user: { ...testUser, id: "another-account" } });
    await expect(store.dispatch(api.endpoints.createProject.initiate({ name: "New project", description: "", status: "PLANNING", deadline: null })).unwrap()).rejects.toMatchObject({ status: 409, data: { error: { code: "SESSION_CHANGED" } } });
    expect(writes).toBe(1);
    expect(store.getState().auth.status).toBe("anonymous");
    store.dispatch(api.util.resetApiState());
  });
});

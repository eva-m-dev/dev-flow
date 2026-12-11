import { afterEach, describe, expect, it, vi } from "vitest";

const user = { id: "user", name: "Alex", email: "alex@example.test", avatarUrl: null, theme: "SYSTEM" };

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.resetModules(); });

describe("authentication API client", () => {
  it("uses credentials and CSRF for registration, without storing tokens in browser storage", async () => {
    const storage = vi.spyOn(Storage.prototype, "setItem");
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ data: { token: "a".repeat(64) } }))
      .mockResolvedValueOnce(Response.json({ data: { user } }));
    vi.stubGlobal("fetch", fetch);
    const { authApi } = await import("./auth-api");
    await authApi.register({ name: "Alex", email: user.email, password: "development-password" });
    expect(fetch).toHaveBeenLastCalledWith(expect.stringContaining("/auth/register"), expect.objectContaining({
      credentials: "include",
      headers: expect.objectContaining({ "X-CSRF-Token": "a".repeat(64) }),
    }));
    expect(storage).not.toHaveBeenCalled();
  });

  it("shares a single in-flight refresh across simultaneous recovery calls", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ error: { code: "UNAUTHENTICATED", message: "Expired" } }, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ data: { token: "a".repeat(64) } }))
      .mockResolvedValueOnce(Response.json({ data: { user } }));
    vi.stubGlobal("fetch", fetch);
    const { recoverSession } = await import("./auth-api");
    const results = await Promise.all([recoverSession(), recoverSession()]);
    expect(results).toEqual([{ user }, { user }]);
    expect(fetch.mock.calls.filter(([url]) => typeof url === "string" && url.endsWith("/auth/refresh"))).toHaveLength(1);
  });

  it("does not refresh or discard a session when me fails with a server error", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ error: { code: "INTERNAL_ERROR", message: "Try again" } }, { status: 500 }));
    vi.stubGlobal("fetch", fetch);
    const { recoverSession } = await import("./auth-api");
    await expect(recoverSession()).rejects.toMatchObject({ status: 500 });
    expect(fetch).toHaveBeenCalledOnce();
  });
});

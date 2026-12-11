import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearCsrfToken } from "@/services/auth-api";
import { themeUpdated } from "@/features/profile/profile-slice";
import { api } from "@/services/api";
import { json, mockFetch, page, renderWithStore, testProject, testUser } from "@/test/resources";
import { ProfileSettings } from "./profile-settings";
import { PasswordSettings } from "./password-settings";
import { NotificationSettings } from "./notification-settings";

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
beforeEach(clearCsrfToken);
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe("account settings", () => {
  it("loads and saves the assignment preference, retaining the selection on failure", async () => {
    let enabled = true;
    let fail = true;
    mockFetch(async (_url, request) => {
      if (request.method === "PATCH") {
        if (fail) return json({ error: { code: "UNAVAILABLE", message: "Cannot save preference." } }, 503);
        enabled = (await request.json() as { taskAssignmentNotifications: boolean }).taskAssignmentNotifications;
      }
      return json({ data: { taskAssignmentNotifications: enabled } });
    });
    const { unmount } = renderWithStore(<NotificationSettings />);
    const checkbox = await screen.findByRole("checkbox", { name: "Task assignment notifications" });
    expect(checkbox).toBeChecked();
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole("button", { name: "Save notifications" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Cannot save preference.");
    expect(checkbox).not.toBeChecked();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Save notifications" }));
    expect(await screen.findByText("Notification preference saved.")).toBeVisible();
    await waitFor(() => expect(screen.getByRole("button", { name: "Save notifications" })).toBeDisabled());
    unmount();
    renderWithStore(<NotificationSettings />);
    expect(await screen.findByRole("checkbox", { name: "Task assignment notifications" })).not.toBeChecked();
  });

  it("validates the avatar, surfaces errors, and saves profile details without overwriting a newer theme", async () => {
    let fail = true;
    const bodies: unknown[] = [];
    mockFetch(async (_url, request) => {
      const body: { name: string; avatarUrl: string | null } = await request.json();
      bodies.push(body);
      return fail ? json({ error: { code: "UNAVAILABLE", message: "Cannot save profile." } }, 503)
        : json({ data: { ...testUser, ...body } });
    });
    const { store } = renderWithStore(<ProfileSettings />);
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Updated Name" } });
    fireEvent.change(screen.getByLabelText("Avatar URL"), { target: { value: "http://example.test/avatar.png" } });
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    expect(await screen.findByRole("alert")).toBeVisible();
    expect(bodies).toHaveLength(0);
    fireEvent.change(screen.getByLabelText("Avatar URL"), { target: { value: "https://example.test/avatar.png" } });
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    expect(await screen.findByText("Cannot save profile.")).toHaveAttribute("role", "alert");
    expect(store.getState().profile.user?.name).toBe(testUser.name);
    store.dispatch(themeUpdated({ id: testUser.id, theme: "DARK" }));
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Profile saved.");
    expect(bodies.at(-1)).toEqual({ name: "Updated Name", avatarUrl: "https://example.test/avatar.png" });
    expect(store.getState().profile.user).toMatchObject({ name: "Updated Name", theme: "DARK", avatarUrl: "https://example.test/avatar.png" });
    expect(screen.getByRole("button", { name: "Save profile" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Avatar URL"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    await waitFor(() => expect(store.getState().profile.user?.avatarUrl).toBeNull());
    expect(bodies.at(-1)).toEqual({ name: "Updated Name", avatarUrl: null });
  });

  it("validates confirmation, preserves the session on failure, and signs out after a successful password change", async () => {
    let fail = true;
    let calls = 0;
    mockFetch(() => {
      calls++;
      return fail ? json({ error: { code: "INVALID_CURRENT_PASSWORD", message: "Current password is incorrect." } }, 400)
        : json({ data: { message: "Password updated. Please sign in with your new password." } });
    });
    const { store } = renderWithStore(<PasswordSettings />);
    await store.dispatch(api.util.upsertQueryData("projects", { page: 1, pageSize: 12 }, page([testProject])));
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "old-password-123" } });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "new-password-123" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "mismatch" } });
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Passwords do not match");
    expect(calls).toBe(0);
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "new-password-123" } });
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByText("Current password is incorrect.")).toHaveAttribute("role", "alert");
    expect(store.getState().auth.status).toBe("authenticated");
    expect(router.replace).not.toHaveBeenCalled();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
    expect(store.getState().auth.status).toBe("anonymous");
    expect(store.getState().profile.user).toBeNull();
    expect(store.getState().api.queries).toEqual({});
    expect(calls).toBe(2);
  });
});

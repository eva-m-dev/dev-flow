import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "./app-shell";
import { ApiClientError, authApi } from "@/services/auth-api";
import { StoreProvider } from "@/store/store-provider";

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => "/projects", useRouter: () => router }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const user = { id: "user", name: "Alex Morgan", email: "alex@example.test", avatarUrl: null, theme: "SYSTEM" as const };
afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); });

describe("application shell", () => {
  it("shows a saved avatar and falls back to initials if it fails", () => {
    const withAvatar = { ...user, avatarUrl: "https://example.test/avatar.png" };
    const { container } = render(<StoreProvider initialUser={withAvatar}><AppShell user={withAvatar}><h1>Projects</h1></AppShell></StoreProvider>);
    const avatar = screen.getByLabelText("Signed in as Alex Morgan");
    const image = container.querySelector("img");
    expect(image).toHaveAttribute("src", withAvatar.avatarUrl);
    expect(image).toHaveAttribute("referrerpolicy", "no-referrer");
    if (!image) throw new Error("Expected avatar image");
    fireEvent.error(image);
    expect(avatar).toHaveTextContent("AM");
  });

  it("keeps navigation accessible and highlights the current page when collapsed", () => {
    render(<StoreProvider initialUser={user}><AppShell user={user}><h1>Projects</h1></AppShell></StoreProvider>);
    const nav = screen.getByRole("navigation", { name: "Workspace navigation" });
    expect(within(nav).getByRole("link", { name: "Projects" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toHaveAttribute("aria-expanded", "false");
    expect(within(nav).getByRole("link", { name: "Projects" })).toHaveAttribute("href", "/projects");
  });

  it("opens mobile navigation and closes it after a destination is selected", async () => {
    render(<StoreProvider initialUser={user}><AppShell user={user}><h1>Projects</h1></AppShell></StoreProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));
    const dialog = await screen.findByRole("dialog", { name: "DevFlow workspace" });
    const tasks = within(dialog).getByRole("link", { name: "Tasks" });
    tasks.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(tasks);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("retains the workspace and surfaces a failed logout instead of pretending to sign out", async () => {
    vi.spyOn(authApi, "logout").mockRejectedValue(new ApiClientError(0, "NETWORK_ERROR", "Server is unavailable."));
    render(<StoreProvider initialUser={user}><AppShell user={user}><h1>Projects</h1></AppShell></StoreProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Server is unavailable.");
    expect(router.replace).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeEnabled();
  });

  it("clears the visible workspace and navigates only once after successful logout", async () => {
    vi.spyOn(authApi, "logout").mockResolvedValue({ message: "Signed out." });
    render(<StoreProvider initialUser={user}><AppShell user={user}><h1>Private projects</h1></AppShell></StoreProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
    expect(router.replace).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("heading", { name: "Private projects" })).not.toBeInTheDocument();
  });
});

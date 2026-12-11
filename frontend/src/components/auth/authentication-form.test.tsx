import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthenticationForm } from "./authentication-form";
import { ApiClientError, authApi } from "@/services/auth-api";
import { StoreProvider } from "@/store/store-provider";

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); });

const user = { id: "user", name: "Alex Morgan", email: "alex@example.test", avatarUrl: null, theme: "SYSTEM" as const };

describe("authentication forms", () => {
  it("validates registration before submitting and rejects mismatched confirmation", async () => {
    const register = vi.spyOn(authApi, "register");
    render(<StoreProvider><AuthenticationForm mode="register" /></StoreProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Enter a valid email address")).toBeVisible();
    expect(register).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Alex Morgan" } });
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "alex@example.test" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "development-password" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "different-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Passwords do not match")).toBeVisible();
    expect(register).not.toHaveBeenCalled();
  });

  it("submits registration to the API without confirmation fields and navigates only on success", async () => {
    const register = vi.spyOn(authApi, "register").mockResolvedValue({ user });
    render(<StoreProvider><AuthenticationForm mode="register" /></StoreProvider>);
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: " Alex Morgan " } });
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "ALEX@EXAMPLE.TEST" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "development-password" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "development-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(register).toHaveBeenCalledWith({ name: "Alex Morgan", email: "alex@example.test", password: "development-password" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/dashboard"));
  });

  it("shows server credential errors and allows retry without redirecting", async () => {
    vi.spyOn(authApi, "login").mockRejectedValue(new ApiClientError(401, "INVALID_CREDENTIALS", "Email or password is incorrect."));
    render(<StoreProvider><AuthenticationForm mode="login" next="/projects" /></StoreProvider>);
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "alex@example.test" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "wrong-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Email or password is incorrect.");
    expect(router.replace).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });
});

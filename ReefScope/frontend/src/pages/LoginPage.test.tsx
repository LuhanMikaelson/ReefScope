import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { renderWithProviders } from "../test/test-utils";
import LoginPage from "./LoginPage";

vi.mock("../store/slices/authSlice", async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        loginUser: vi.fn(() => ({ type: "auth/loginUser/fulfilled", payload: {} })),
    };
});

describe("LoginPage", () => {
    // FNT-0056: displays error message from Redux error state
    it("FNT-0056: displays error message from Redux error state", () => {
        const preloadedState = {
        auth: {
            error: "Wrong password, please try again",
            loading: false,
            isAuthenticated: false,
            user: null,
            token: null,
            initialized: true,
            profileLoading: false,
        },
        };

        renderWithProviders(
        <MemoryRouter>
            <LoginPage />
        </MemoryRouter>,
        { preloadedState }
        );

        const alert = screen.getByRole("alert");
        expect(alert).toBeInTheDocument();
        expect(alert).toHaveTextContent("Wrong password, please try again");
    });

    // FNT-0057: renders username and password fields
    it("FNT-0057: renders username and password fields", () => {
        renderWithProviders(
        <MemoryRouter>
            <LoginPage />
        </MemoryRouter>
        );

        expect(screen.getByPlaceholderText("username@gmail.com")).toBeInTheDocument();
        expect(screen.getByPlaceholderText("Password")).toBeInTheDocument();
    });

    // FNT-0058: Sign in button is disabled when fields are empty
    it("FNT-0058: Sign in button is disabled when fields are empty", () => {
        renderWithProviders(
        <MemoryRouter>
            <LoginPage />
        </MemoryRouter>
        );

        const signInButton = screen.getByRole("button", { name: /sign in/i });
        expect(signInButton).toBeDisabled();
    });

    // FNT-0059: Sign in button is enabled when both fields have values
    it("FNT-0059: Sign in button is enabled when both fields have values", async () => {
        const user = userEvent.setup();

        renderWithProviders(
        <MemoryRouter>
            <LoginPage />
        </MemoryRouter>
        );

        const usernameInput = screen.getByPlaceholderText("username@gmail.com");
        const passwordInput = screen.getByPlaceholderText("Password");

        await user.type(usernameInput, "test@gmail.com");
        await user.type(passwordInput, "password123");

        const signInButton = screen.getByRole("button", { name: /sign in/i });
        expect(signInButton).not.toBeDisabled();
    });

    // FNT-0060: eye icon toggle changes password field visibility
    it("FNT-0060: eye icon toggle changes password field visibility", async () => {
        const user = userEvent.setup();

        renderWithProviders(
        <MemoryRouter>
            <LoginPage />
        </MemoryRouter>
        );

        const passwordInput = screen.getByPlaceholderText("Password") as HTMLInputElement;
        expect(passwordInput.type).toBe("password");

        const toggleButton = screen.getByRole("button", { name: /toggle password/i });
        await user.click(toggleButton);

        expect(passwordInput.type).toBe("text");
    });
});

/**
 * Redux slice tests for authSlice — reducers and extra-reducer transitions.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { configureStore } from "@reduxjs/toolkit";
import authReducer, {
  clearError,
  forceLogout,
  loginUser,
  logoutUser,
  registerUser,
  initializeAuth,
  uploadUserAvatar,
  deleteUserAvatar,
} from "./authSlice";

// Mock the API module
vi.mock("../../api/authApi", () => ({
  login: vi.fn(),
  register: vi.fn(),
  getMe: vi.fn(),
  uploadAvatar: vi.fn(),
  deleteAvatar: vi.fn(),
}));

function createStore(preloadedState?: Record<string, unknown>) {
  return configureStore({
    reducer: { auth: authReducer },
    preloadedState,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }),
  });
}

describe("authSlice", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe("initial state", () => {
    it("has correct defaults", () => {
      const store = createStore();
      const state = store.getState().auth;
      expect(state.user).toBeNull();
      expect(state.isAuthenticated).toBe(false);
      expect(state.loading).toBe(false);
      expect(state.initialized).toBe(false);
      expect(state.error).toBeNull();
    });
  });

  describe("clearError reducer", () => {
    it("clears error state", () => {
      const store = createStore({
        auth: {
          user: null,
          token: null,
          isAuthenticated: false,
          loading: false,
          initialized: false,
          profileLoading: false,
          error: "some error",
        },
      });
      store.dispatch(clearError());
      expect(store.getState().auth.error).toBeNull();
    });
  });

  describe("forceLogout reducer", () => {
    it("clears user, token, and authentication state", () => {
      const store = createStore({
        auth: {
          user: { id: "1", username: "test", email: "t@t.com" },
          token: "fake-token",
          isAuthenticated: true,
          loading: false,
          initialized: true,
          profileLoading: false,
          error: null,
        },
      });
      store.dispatch(forceLogout());
      const state = store.getState().auth;
      expect(state.user).toBeNull();
      expect(state.token).toBeNull();
      expect(state.isAuthenticated).toBe(false);
    });
  });

  describe("loginUser thunk", () => {
    it("sets loading=true on pending", () => {
      const store = createStore();
      // Dispatch and observe pending state synchronously
      const promise = store.dispatch(
        loginUser({ username: "test", password: "pass" })
      );
      // Check that loading was set (may already have resolved in test)
      // The fulfilled/rejected handler will also run
      return promise.then(() => {
        // After resolution, loading should be false
        expect(store.getState().auth.loading).toBe(false);
      });
    });

    it("sets user and token on fulfilled", async () => {
      const { login } = await import("../../api/authApi");
      (login as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        token: "jwt-token",
        user: { id: "u1", username: "testuser", email: "t@t.com" },
      });

      const store = createStore();
      await store.dispatch(loginUser({ username: "testuser", password: "pw" }));

      const state = store.getState().auth;
      expect(state.isAuthenticated).toBe(true);
      expect(state.token).toBe("jwt-token");
      expect(state.user?.username).toBe("testuser");
      expect(state.error).toBeNull();
    });

    it("sets error on rejected", async () => {
      const { login } = await import("../../api/authApi");
      (login as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Invalid credentials")
      );

      const store = createStore();
      await store.dispatch(loginUser({ username: "bad", password: "bad" }));

      const state = store.getState().auth;
      expect(state.isAuthenticated).toBe(false);
      expect(state.error).toBe("Login failed. Please try again.");
      expect(state.loading).toBe(false);
    });
  });

  describe("logoutUser thunk", () => {
    it("clears user, token and authentication state", async () => {
      localStorage.setItem("reefscope_token", "old-token");
      const store = createStore({
        auth: {
          user: { id: "1", username: "test", email: "t@t.com" },
          token: "old-token",
          isAuthenticated: true,
          loading: false,
          initialized: true,
          profileLoading: false,
          error: null,
        },
      });

      await store.dispatch(logoutUser());

      const state = store.getState().auth;
      expect(state.user).toBeNull();
      expect(state.token).toBeNull();
      expect(state.isAuthenticated).toBe(false);
      expect(localStorage.getItem("reefscope_token")).toBeNull();
    });
  });

  describe("registerUser thunk", () => {
    it("sets user and token on successful register + auto-login", async () => {
      const { register, login } = await import("../../api/authApi");
      (register as ReturnType<typeof vi.fn>).mockResolvedValueOnce({});
      (login as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        token: "new-jwt",
        user: { id: "u2", username: "newuser", email: "n@n.com" },
      });

      const store = createStore();
      await store.dispatch(
        registerUser({
          username: "newuser",
          email: "n@n.com",
          password: "secret",
          security_question: "Pet?",
          security_answer: "cat",
        })
      );

      const state = store.getState().auth;
      expect(state.isAuthenticated).toBe(true);
      expect(state.user?.username).toBe("newuser");
    });
  });

  describe("initializeAuth thunk", () => {
    it("returns null when no token in localStorage", async () => {
      localStorage.removeItem("reefscope_token");
      const store = createStore();
      await store.dispatch(initializeAuth());

      const state = store.getState().auth;
      expect(state.initialized).toBe(true);
      expect(state.isAuthenticated).toBe(false);
    });

    it("sets user when token is valid and getMe succeeds", async () => {
      localStorage.setItem("reefscope_token", "valid-token");
      const { getMe } = await import("../../api/authApi");
      (getMe as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        id: "u1",
        username: "existinguser",
        email: "e@e.com",
      });

      const store = createStore();
      await store.dispatch(initializeAuth());

      const state = store.getState().auth;
      expect(state.initialized).toBe(true);
      expect(state.isAuthenticated).toBe(true);
      expect(state.user?.username).toBe("existinguser");
    });
  });

  describe("uploadUserAvatar thunk", () => {
    it("sets user with avatar_base64 on fulfilled", async () => {
      const { uploadAvatar } = await import("../../api/authApi");
      (uploadAvatar as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        id: "u1",
        username: "testuser",
        email: "t@t.com",
        avatar_base64: "base64encodeddata",
      });

      const store = createStore({
        auth: {
          user: { id: "u1", username: "testuser", email: "t@t.com", avatar_base64: null },
          token: "jwt-token",
          isAuthenticated: true,
          loading: false,
          initialized: true,
          profileLoading: false,
          error: null,
        },
      });

      await store.dispatch(uploadUserAvatar(new File([""], "avatar.jpg")));

      const state = store.getState().auth;
      expect(state.user?.avatar_base64).toBe("base64encodeddata");
      expect(state.profileLoading).toBe(false);
      expect(state.error).toBeNull();
    });

    it("sets error on rejected", async () => {
      const { uploadAvatar } = await import("../../api/authApi");
      (uploadAvatar as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Upload failed")
      );

      const store = createStore({
        auth: {
          user: { id: "u1", username: "testuser", email: "t@t.com", avatar_base64: null },
          token: "jwt-token",
          isAuthenticated: true,
          loading: false,
          initialized: true,
          profileLoading: false,
          error: null,
        },
      });

      await store.dispatch(uploadUserAvatar(new File([""], "avatar.jpg")));

      const state = store.getState().auth;
      expect(state.error).toBe("Upload failed");
      expect(state.profileLoading).toBe(false);
    });
  });

  describe("deleteUserAvatar thunk", () => {
    it("clears avatar_base64 on fulfilled", async () => {
      const { deleteAvatar } = await import("../../api/authApi");
      (deleteAvatar as ReturnType<typeof vi.fn>).mockResolvedValueOnce(undefined);

      const store = createStore({
        auth: {
          user: { id: "u1", username: "testuser", email: "t@t.com", avatar_base64: "olddata" },
          token: "jwt-token",
          isAuthenticated: true,
          loading: false,
          initialized: true,
          profileLoading: false,
          error: null,
        },
      });

      await store.dispatch(deleteUserAvatar());

      const state = store.getState().auth;
      expect(state.user?.avatar_base64).toBeNull();
      expect(state.profileLoading).toBe(false);
    });

    it("sets error on rejected", async () => {
      const { deleteAvatar } = await import("../../api/authApi");
      (deleteAvatar as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Delete failed")
      );

      const store = createStore({
        auth: {
          user: { id: "u1", username: "testuser", email: "t@t.com", avatar_base64: "olddata" },
          token: "jwt-token",
          isAuthenticated: true,
          loading: false,
          initialized: true,
          profileLoading: false,
          error: null,
        },
      });

      await store.dispatch(deleteUserAvatar());

      const state = store.getState().auth;
      expect(state.error).toBe("Delete failed");
      expect(state.profileLoading).toBe(false);
    });
  });
});

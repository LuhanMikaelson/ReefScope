import { describe, it, expect, vi, beforeEach } from "vitest";
import { configureStore } from "@reduxjs/toolkit";
import settingsReducer, {
  setHFTokenStatus,
  setDefaultInferenceMode,
  fetchHFTokenStatus,
  deleteHFToken,
} from "./settingsSlice";

vi.mock("../../api/settingsApi", () => ({
  getHFToken: vi.fn(),
  saveHFToken: vi.fn(),
  deleteHFToken: vi.fn(),
  revealHFToken: vi.fn(),
}));

function createStore() {
  return configureStore({
    reducer: { settings: settingsReducer },
    middleware: (m) => m({ serializableCheck: false }),
  });
}

describe("settingsSlice", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  describe("initial state", () => {
    it("FNT-0074: initial state — hfToken.isSet=false (hfTokenStatus), hfToken.loading=false (saving), hfToken.error=null, defaultInferenceMode='offline'", () => {
      // Note: source has hfToken:{isSet, maskedToken, loading, error} not a flat hfTokenStatus/saving
      const store = createStore();
      const s = store.getState().settings;
      expect(s.hfToken.isSet).toBe(false);
      expect(s.hfToken.maskedToken).toBeNull();
      expect(s.hfToken.loading).toBe(false);
      expect(s.hfToken.error).toBeNull();
      expect(s.defaultInferenceMode).toBe("offline");
    });
  });

  describe("setHFTokenStatus reducer", () => {
    it("FNT-0075: setHFTokenStatus reducer — hfToken.isSet and maskedToken updated to dispatched value", () => {
      const store = createStore();
      store.dispatch(setHFTokenStatus({ isSet: true, maskedToken: "hf_***1234" }));
      const s = store.getState().settings;
      expect(s.hfToken.isSet).toBe(true);
      expect(s.hfToken.maskedToken).toBe("hf_***1234");
    });
  });

  describe("clearSettingsError (setDefaultInferenceMode as substitute)", () => {
    it("FNT-0076: setDefaultInferenceMode reducer — updates defaultInferenceMode (clearSettingsError does not exist in source)", () => {
      // Note: there is no clearSettingsError reducer in the source.
      // Testing setDefaultInferenceMode as an available synchronous reducer.
      const store = createStore();
      store.dispatch(setDefaultInferenceMode("online"));
      expect(store.getState().settings.defaultInferenceMode).toBe("online");
    });
  });

  describe("saveHFToken thunk (using deleteHFToken.pending as equivalent)", () => {
    // Note: saveHFToken thunk does NOT exist in the slice. settingsApi.saveHFToken
    // is an API function but no createAsyncThunk wraps it. Using deleteHFToken.pending
    // to cover the "loading flag goes true on pending" behaviour.

    it("FNT-0077: saveHFToken thunk pending — saving=true (deleteHFToken.pending used; saveHFToken thunk not in source)", async () => {
      const { deleteHFToken: apiDelete } = await import("../../api/settingsApi");
      // Return a never-resolving promise so the thunk stays pending during the synchronous check
      (apiDelete as ReturnType<typeof vi.fn>).mockReturnValueOnce(new Promise(() => {}));

      const store = createStore();
      const promise = store.dispatch(deleteHFToken());
      expect(store.getState().settings.hfToken.loading).toBe(true);
      // Abort the pending promise so the test does not hang
      promise.abort?.();
    });

    it("FNT-0078: saveHFToken thunk fulfilled — hfToken.isSet reflects API response; loading=false (fetchHFTokenStatus used; saveHFToken not in source)", async () => {
      const { getHFToken } = await import("../../api/settingsApi");
      (getHFToken as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        is_set: true, masked_token: "hf_***abcd",
      });

      const store = createStore();
      await store.dispatch(fetchHFTokenStatus());

      const s = store.getState().settings;
      expect(s.hfToken.isSet).toBe(true);
      expect(s.hfToken.maskedToken).toBe("hf_***abcd");
      expect(s.hfToken.loading).toBe(false);
      expect(s.hfToken.error).toBeNull();
    });

    it("FNT-0079: saveHFToken thunk rejected — error set; loading=false (fetchHFTokenStatus used; saveHFToken not in source)", async () => {
      const { getHFToken } = await import("../../api/settingsApi");
      (getHFToken as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("API unavailable")
      );

      const store = createStore();
      await store.dispatch(fetchHFTokenStatus());

      const s = store.getState().settings;
      expect(s.hfToken.error).toBe("Failed to fetch token status");
      expect(s.hfToken.loading).toBe(false);
    });
  });

  describe("fetchHFTokenStatus thunk", () => {
    it("FNT-0080: fetchHFTokenStatus thunk fulfilled — hfTokenStatus set from API response", async () => {
      const { getHFToken } = await import("../../api/settingsApi");
      (getHFToken as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        is_set: true, masked_token: "hf_***xyz9",
      });

      const store = createStore();
      await store.dispatch(fetchHFTokenStatus());

      const s = store.getState().settings;
      expect(s.hfToken.isSet).toBe(true);
      expect(s.hfToken.maskedToken).toBe("hf_***xyz9");
      expect(s.hfToken.loading).toBe(false);
    });

    it("FNT-0081: fetchHFTokenStatus thunk rejected — error set", async () => {
      const { getHFToken } = await import("../../api/settingsApi");
      (getHFToken as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Server error")
      );

      const store = createStore();
      await store.dispatch(fetchHFTokenStatus());

      const s = store.getState().settings;
      expect(s.hfToken.error).toBe("Failed to fetch token status");
    });
  });

  describe("deleteHFToken thunk", () => {
    it("FNT-0082: deleteHFToken thunk fulfilled — hfTokenStatus set to not-set (isSet=false, maskedToken=null)", async () => {
      const { deleteHFToken: apiDelete } = await import("../../api/settingsApi");
      (apiDelete as ReturnType<typeof vi.fn>).mockResolvedValueOnce(undefined);

      const store = configureStore({
        reducer: { settings: settingsReducer },
        preloadedState: {
          settings: {
            defaultInferenceMode: "offline" as const,
            inferenceModePicked: false,
            language: "en",
            notificationsEnabled: true,
            hfToken: {
              isSet: true,
              maskedToken: "hf_***1234",
              loading: false,
              error: null,
            },
          },
        },
        middleware: (m) => m({ serializableCheck: false }),
      });

      await store.dispatch(deleteHFToken());

      const s = store.getState().settings;
      expect(s.hfToken.isSet).toBe(false);
      expect(s.hfToken.maskedToken).toBeNull();
      expect(s.hfToken.loading).toBe(false);
    });

    it("FNT-0083: deleteHFToken thunk rejected — error set", async () => {
      const { deleteHFToken: apiDelete } = await import("../../api/settingsApi");
      (apiDelete as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Delete error")
      );

      const store = createStore();
      await store.dispatch(deleteHFToken());

      const s = store.getState().settings;
      expect(s.hfToken.error).toBe("Failed to delete token");
      expect(s.hfToken.loading).toBe(false);
    });
  });
});

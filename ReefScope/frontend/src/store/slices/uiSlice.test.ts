import { describe, it, expect, vi, beforeEach } from "vitest";
import { configureStore } from "@reduxjs/toolkit";
import uiReducer, { showSnackbar, hideSnackbar } from "./uiSlice";

// No API mocks needed — synchronous reducers only.

function createStore() {
  return configureStore({
    reducer: { ui: uiReducer },
    middleware: (m) => m({ serializableCheck: false }),
  });
}

describe("uiSlice", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("initial state", () => {
    it("FNT-0084: initial state — verify all fields match defaults in the slice", () => {
      // The uiSlice only contains a snackbar sub-state.
      // Sidebar, theme, and notification fields do not exist in the current source.
      const store = createStore();
      const s = store.getState().ui;
      expect(s.snackbar.open).toBe(false);
      expect(s.snackbar.message).toBe("");
      expect(s.snackbar.severity).toBe("info");
    });
  });

  describe("toggleSidebar (showSnackbar / hideSnackbar substitute)", () => {
    it("FNT-0085: toggleSidebar — showSnackbar opens snackbar; hideSnackbar closes it; showSnackbar opens again (toggleSidebar does not exist in source)", () => {
      // Note: toggleSidebar, setSidebarOpen, setTheme, addNotification,
      // removeNotification, and clearNotifications do not exist in the current uiSlice.
      // The slice only exposes showSnackbar and hideSnackbar.
      const store = createStore();

      store.dispatch(showSnackbar({ message: "Hello" }));
      expect(store.getState().ui.snackbar.open).toBe(true);

      store.dispatch(hideSnackbar());
      expect(store.getState().ui.snackbar.open).toBe(false);

      store.dispatch(showSnackbar({ message: "Again" }));
      expect(store.getState().ui.snackbar.open).toBe(true);
    });
  });

  describe("setSidebarOpen (showSnackbar with explicit value)", () => {
    it("FNT-0086: setSidebarOpen — showSnackbar with explicit message sets message field (setSidebarOpen does not exist in source)", () => {
      // Note: setSidebarOpen does not exist; showSnackbar with message is the closest analogue
      const store = createStore();

      store.dispatch(showSnackbar({ message: "Project saved", severity: "success" }));
      expect(store.getState().ui.snackbar.message).toBe("Project saved");
      expect(store.getState().ui.snackbar.open).toBe(true);

      store.dispatch(hideSnackbar());
      expect(store.getState().ui.snackbar.open).toBe(false);
      // message is NOT cleared by hideSnackbar — only open is set to false
    });
  });

  describe("setTheme (showSnackbar severity)", () => {
    it("FNT-0087: setTheme — showSnackbar with severity='warning' sets severity field (setTheme does not exist in source)", () => {
      // Note: setTheme does not exist; severity on showSnackbar is the closest analogue
      const store = createStore();
      store.dispatch(showSnackbar({ message: "Alert!", severity: "warning" }));
      expect(store.getState().ui.snackbar.severity).toBe("warning");
    });
  });

  describe("addNotification (showSnackbar)", () => {
    it("FNT-0088: addNotification — showSnackbar with a notification-like object sets message and severity (addNotification does not exist in source)", () => {
      // Note: addNotification does not exist. Snackbar is the single notification channel.
      const store = createStore();
      store.dispatch(showSnackbar({ message: "Upload complete", severity: "success" }));

      const s = store.getState().ui.snackbar;
      expect(s.open).toBe(true);
      expect(s.message).toBe("Upload complete");
      expect(s.severity).toBe("success");
    });
  });

  describe("removeNotification (hideSnackbar)", () => {
    it("FNT-0089: removeNotification — hideSnackbar closes snackbar; message is preserved (removeNotification does not exist in source)", () => {
      // Note: removeNotification does not exist; hideSnackbar is the close mechanism.
      const store = createStore();
      store.dispatch(showSnackbar({ message: "Info message", severity: "info" }));
      expect(store.getState().ui.snackbar.open).toBe(true);

      store.dispatch(hideSnackbar());
      const s = store.getState().ui.snackbar;
      expect(s.open).toBe(false);
      expect(s.message).toBe("Info message"); // message persists after hide
    });
  });

  describe("clearNotifications (hideSnackbar)", () => {
    it("FNT-0090: clearNotifications — hideSnackbar sets open=false (clearNotifications does not exist in source)", () => {
      // Note: clearNotifications does not exist; hideSnackbar is the single dismiss action.
      const store = createStore();
      store.dispatch(showSnackbar({ message: "Something happened" }));
      store.dispatch(hideSnackbar());
      expect(store.getState().ui.snackbar.open).toBe(false);
    });
  });

  describe("two notifications (two showSnackbar calls)", () => {
    it("FNT-0091: two showSnackbar dispatches — second call overwrites first (source has single snackbar, not a notification array)", () => {
      // Note: source has no notifications array. Two addNotification dispatches would
      // append items, but in the actual uiSlice two showSnackbar calls overwrite each other.
      const store = createStore();

      store.dispatch(showSnackbar({ message: "First", severity: "info" }));
      expect(store.getState().ui.snackbar.message).toBe("First");

      store.dispatch(showSnackbar({ message: "Second", severity: "error" }));
      const s = store.getState().ui.snackbar;
      expect(s.message).toBe("Second");
      expect(s.severity).toBe("error");
      expect(s.open).toBe(true);
    });
  });
});

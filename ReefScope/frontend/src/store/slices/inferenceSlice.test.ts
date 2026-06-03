import { describe, it, expect, vi, beforeEach } from "vitest";
import { configureStore } from "@reduxjs/toolkit";
import inferenceReducer, {
  resetInference,
  setPreviewUrl,
  fetchModelStatus,
  loadModel,
  runInference,
} from "./inferenceSlice";

vi.mock("../../api/inferenceApi", () => ({
  getModelStatus: vi.fn(),
  loadModel: vi.fn(),
  submitInference: vi.fn(),
  getTaskStatus: vi.fn(),
}));

// setInterval(fn, 0) fires in the next event-loop tick — tests resolve without fake timers
vi.mock("../../utils/constants", () => ({
  POLL_INTERVAL_MS: 0,
  API_BASE_URL: "http://localhost:8000/api",
  NUM_CLASSES: 40,
  ACCEPTED_IMAGE_TYPES: [],
  ACCEPTED_IMAGE_EXTENSIONS: "",
  MAX_IMAGE_SIZE_MB: 50,
  MAX_IMAGE_SIZE_BYTES: 52428800,
}));

const defaultState = {
  modelStatus: null,
  modelLoading: false,
  previewUrl: null,
  mode: "offline" as const,
  taskId: null,
  progress: 0,
  status: "idle" as const,
  result: null,
  error: null,
};

function createStore(overrides: Record<string, unknown> = {}) {
  return configureStore({
    reducer: { inference: inferenceReducer },
    preloadedState: { inference: { ...defaultState, ...overrides } },
    middleware: (m) => m({ serializableCheck: false }),
  });
}

const mockModelStatus = {
  loaded: true,
  model_id: "sam2-hiera-large",
  device: "cuda",
  cache_dir: "/root/.cache/sam2",
};

const mockInferenceResult = {
  overlay_base64: "b64overlay==",
  label_map_base64: "b64label==",
  class_stats: { 6: { name: "Hard Coral", pixel_count: 1000, percentage: 40.0 } },
  image_width: 640,
  image_height: 480,
};

describe("inferenceSlice", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("initial state", () => {
    it("FNT-0049: initial state — status='idle', progress=0, result=null, error=null, modelLoading=false, modelStatus=null", () => {
      // Note: source has modelStatus (ModelStatus | null) not a plain modelLoaded boolean
      const store = createStore();
      const s = store.getState().inference;
      expect(s.status).toBe("idle");
      expect(s.progress).toBe(0);
      expect(s.result).toBeNull();
      expect(s.error).toBeNull();
      expect(s.modelLoading).toBe(false);
      expect(s.modelStatus).toBeNull();
    });
  });

  describe("resetInference reducer", () => {
    it("FNT-0050: resetInference reducer — all fields reset to initial values after being set", () => {
      const store = createStore({
        status: "completed" as const,
        progress: 1,
        result: mockInferenceResult,
        error: "old error",
        taskId: "t1",
      });
      store.dispatch(resetInference());
      const s = store.getState().inference;
      expect(s.status).toBe("idle");
      expect(s.progress).toBe(0);
      expect(s.result).toBeNull();
      expect(s.error).toBeNull();
      expect(s.taskId).toBeNull();
    });
  });

  describe("clearInferenceError (resetInference fallback)", () => {
    it("FNT-0051: clearInferenceError reducer — error set to null (clearInferenceError does not exist; resetInference clears error)", () => {
      // Note: there is no clearInferenceError reducer in the source.
      // resetInference() is the available way to clear error.
      const store = createStore({ error: "inference error" });
      store.dispatch(resetInference());
      expect(store.getState().inference.error).toBeNull();
    });
  });

  describe("runInference thunk", () => {
    it("FNT-0052: runInference thunk pending — status set to 'uploading' (dispatch without await, check synchronously)", async () => {
      const { submitInference, getTaskStatus } = await import("../../api/inferenceApi");
      (submitInference as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        task_id: "t1", status: "pending",
      });
      (getTaskStatus as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        task_id: "t1", status: "completed", progress: 100, result: mockInferenceResult,
      });

      const store = createStore();
      const promise = store.dispatch(
        runInference({ file: new File(["img"], "photo.jpg"), mode: "offline" })
      );
      expect(store.getState().inference.status).toBe("uploading");
      await promise;
    });

    it("FNT-0053: runInference thunk fulfilled — result set from payload; status='completed'; progress=1", async () => {
      const { submitInference, getTaskStatus } = await import("../../api/inferenceApi");
      (submitInference as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        task_id: "t1", status: "pending",
      });
      (getTaskStatus as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        task_id: "t1", status: "completed", progress: 100, result: mockInferenceResult,
      });

      const store = createStore();
      await store.dispatch(
        runInference({ file: new File(["img"], "photo.jpg"), mode: "offline" })
      );

      const s = store.getState().inference;
      expect(s.status).toBe("completed");
      expect(s.progress).toBe(1); // slice sets progress=1 on fulfilled, not 100
      expect(s.result).toEqual(mockInferenceResult);
    });

    it("FNT-0054: runInference thunk rejected — error set; status='failed'", async () => {
      const { submitInference, getTaskStatus } = await import("../../api/inferenceApi");
      (submitInference as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        task_id: "t1", status: "pending",
      });
      (getTaskStatus as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        task_id: "t1", status: "failed", progress: 0, error: "GPU out of memory",
      });

      const store = createStore();
      await store.dispatch(
        runInference({ file: new File(["img"], "photo.jpg"), mode: "offline" })
      );

      const s = store.getState().inference;
      expect(s.status).toBe("failed");
      expect(s.error).toBe("GPU out of memory");
    });
  });

  describe("fetchModelStatus (checkModelStatus) thunk", () => {
    // Source thunk name is fetchModelStatus, not checkModelStatus

    it("FNT-0055: checkModelStatus thunk fulfilled with loaded=true — modelStatus.loaded=true", async () => {
      const { getModelStatus } = await import("../../api/inferenceApi");
      (getModelStatus as ReturnType<typeof vi.fn>).mockResolvedValueOnce(mockModelStatus);

      const store = createStore();
      await store.dispatch(fetchModelStatus());

      expect(store.getState().inference.modelStatus?.loaded).toBe(true);
      expect(store.getState().inference.modelStatus?.model_id).toBe("sam2-hiera-large");
    });

    it("FNT-0056: checkModelStatus thunk fulfilled with loaded=false — modelStatus.loaded=false", async () => {
      const { getModelStatus } = await import("../../api/inferenceApi");
      (getModelStatus as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        ...mockModelStatus, loaded: false, model_id: null,
      });

      const store = createStore();
      await store.dispatch(fetchModelStatus());

      expect(store.getState().inference.modelStatus?.loaded).toBe(false);
    });

    it("FNT-0057: checkModelStatus thunk rejected — no state mutation (no rejected handler in slice for fetchModelStatus)", async () => {
      const { getModelStatus } = await import("../../api/inferenceApi");
      (getModelStatus as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Model service unavailable")
      );

      const store = createStore();
      await store.dispatch(fetchModelStatus());

      // The slice has no rejected handler for fetchModelStatus — state is unchanged
      const s = store.getState().inference;
      expect(s.modelStatus).toBeNull();
      expect(s.error).toBeNull();
    });
  });

  describe("setProgress action", () => {
    it("FNT-0058: setInferenceProgress action — progress field updated to dispatched value", () => {
      // Source action name is setProgress (exported via inferenceSlice.actions internally).
      // It is dispatched from within runInference thunk. Test via raw action type.
      const store = createStore();
      store.dispatch({ type: "inference/setProgress", payload: 42 });
      expect(store.getState().inference.progress).toBe(42);
    });
  });

  describe("loadModel thunk", () => {
    it("FNT-0059: loadModel thunk fulfilled — modelLoading=false; modelStatus.loaded=true when modelStatus was non-null", async () => {
      const { loadModel: apiLoadModel } = await import("../../api/inferenceApi");
      (apiLoadModel as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        status: "loaded", model_id: "sam2-hiera-large",
      });

      // Preload a non-null modelStatus so the slice's `if (state.modelStatus)` branch fires
      const store = createStore({
        modelStatus: { loaded: false, model_id: null, device: "cpu", cache_dir: "/cache" },
      });
      await store.dispatch(loadModel());

      const s = store.getState().inference;
      expect(s.modelLoading).toBe(false);
      expect(s.modelStatus?.loaded).toBe(true);
    });

    it("FNT-0060: loadModel thunk rejected — modelLoading=false; modelStatus remains unchanged (no error field set by rejected handler)", async () => {
      const { loadModel: apiLoadModel } = await import("../../api/inferenceApi");
      (apiLoadModel as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Model download failed")
      );

      const store = createStore();
      await store.dispatch(loadModel());

      // loadModel.rejected only sets modelLoading=false; no error field in slice
      expect(store.getState().inference.modelLoading).toBe(false);
      expect(store.getState().inference.modelStatus).toBeNull();
    });
  });
});

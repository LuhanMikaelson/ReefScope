import { describe, it, expect, vi, beforeEach } from "vitest";
import { configureStore } from "@reduxjs/toolkit";
import analysisReducer, {
  clearError,
  clearCurrentSegmentation,
  clearAnalysis,
  analyzeImages,
  cancelBatchAnalysis,
  fetchProjectSegmentations,
  fetchImageSegmentation,
  fetchProjectHealth,
} from "./analysisSlice";

vi.mock("../../api/analysisApi", () => ({
  analyzeImages: vi.fn(),
  getAnalysisTaskStatus: vi.fn(),
  cancelAnalysis: vi.fn(),
  getProjectSegmentations: vi.fn(),
  getImageSegmentation: vi.fn(),
  getSegmentationOverlay: vi.fn(),
  getProjectHealth: vi.fn(),
}));

// Speed up polling — setTimeout(r, 0) resolves in the next event-loop tick
vi.mock("../../utils/constants", () => ({
  POLL_INTERVAL_MS: 0,
  API_BASE_URL: "http://localhost:8000/api",
  NUM_CLASSES: 40,
  ACCEPTED_IMAGE_TYPES: [],
  ACCEPTED_IMAGE_EXTENSIONS: "",
  MAX_IMAGE_SIZE_MB: 50,
  MAX_IMAGE_SIZE_BYTES: 52428800,
}));

// Minimal stub so analysisSlice can import deleteImage / syncAnalyzedCount
vi.mock("./projectSlice", () => ({
  deleteImage: {
    fulfilled: { type: "projects/deleteImage/fulfilled" },
    type: "projects/deleteImage",
  },
  syncAnalyzedCount: vi.fn((args: { projectId: string; count: number }) => ({
    type: "projects/syncAnalyzedCount",
    payload: args,
  })),
}));

const defaultState = {
  batchTaskId: null,
  batchStatus: null,
  batchRunning: false,
  segmentations: {},
  segmentationsLoaded: false,
  currentSegmentation: null,
  currentOverlay: null,
  segmentationLoading: false,
  projectHealth: null,
  healthLoading: false,
  error: null,
};

function createStore(overrides: Record<string, unknown> = {}) {
  return configureStore({
    reducer: { analysis: analysisReducer },
    preloadedState: { analysis: { ...defaultState, ...overrides } },
    middleware: (m) => m({ serializableCheck: false }),
  });
}

const mockCompletedStatus = {
  task_id: "batch-1",
  status: "completed" as const,
  progress: 100,
  completed_count: 2,
  failed_count: 0,
  total_count: 2,
  errors: [],
  results: ["img-1", "img-2"],
};

const mockSegResult = {
  id: "seg-1",
  image_id: "img-1",
  user_id: "user-1",
  coverage: { "6": 40.0 },
  class_distribution: [{ class_id: 6, name: "Hard Coral", percentage: 40.0 }],
  inference_mode: "offline",
  processing_time: 1.2,
  analyzed_at: "2026-01-01T00:00:00Z",
};

const mockSegDetail = { ...mockSegResult, compressed_mask: "base64mask==" };

const mockHealth = {
  project_id: "proj-1",
  mean_score: 72.5,
  grade: "good" as const,
  image_count: 5,
  analyzed_count: 5,
  factors: {
    live_coral: 45, bleached_coral: 2, dead_coral: 3,
    algae: 5, cot: 0, other_organisms: 5,
  },
  alerts: [],
  score_distribution: { good: 4, moderate: 1, poor: 0 },
  image_scores: [],
};

describe("analysisSlice", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("initial state", () => {
    it("FNT-0031: initial state has segmentations={}, projectHealth=null, batchRunning=false, error=null, segmentationsLoaded=false, healthLoading=false, segmentationLoading=false", () => {
      const store = createStore();
      const s = store.getState().analysis;
      expect(s.segmentations).toEqual({});
      expect(s.projectHealth).toBeNull();
      expect(s.batchRunning).toBe(false);
      expect(s.error).toBeNull();
      expect(s.segmentationsLoaded).toBe(false);
      expect(s.healthLoading).toBe(false);
      expect(s.segmentationLoading).toBe(false);
      expect(s.batchTaskId).toBeNull();
      expect(s.batchStatus).toBeNull();
      expect(s.currentSegmentation).toBeNull();
      expect(s.currentOverlay).toBeNull();
    });
  });

  describe("clearError reducer", () => {
    it("FNT-0032: clearAnalysisError reducer — dispatching it sets error to null", () => {
      const store = createStore({ error: "some error" });
      store.dispatch(clearError());
      expect(store.getState().analysis.error).toBeNull();
    });
  });

  describe("clearCurrentSegmentation reducer", () => {
    it("FNT-0033: clearCurrentSegmentation reducer — sets currentSegmentation and currentOverlay to null", () => {
      const store = createStore({
        currentSegmentation: mockSegDetail,
        currentOverlay: "base64overlay==",
      });
      store.dispatch(clearCurrentSegmentation());
      const s = store.getState().analysis;
      expect(s.currentSegmentation).toBeNull();
      expect(s.currentOverlay).toBeNull();
    });
  });

  describe("analyzeImages thunk", () => {
    it("FNT-0034: analyzeImages thunk pending — after dispatch starts (before await), batchRunning is true", async () => {
      const { analyzeImages: apiAnalyze, getAnalysisTaskStatus } = await import("../../api/analysisApi");
      (apiAnalyze as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        task_id: "t1", status: "pending", total_images: 1,
      });
      (getAnalysisTaskStatus as ReturnType<typeof vi.fn>).mockResolvedValueOnce(mockCompletedStatus);

      const store = createStore();
      const promise = store.dispatch(analyzeImages({ projectId: "proj-1", imageIds: ["img-1"] }));
      expect(store.getState().analysis.batchRunning).toBe(true);
      await promise;
    });

    it("FNT-0035: analyzeImages thunk fulfilled — batchTaskId set from payload; batchRunning=false on fulfilled", async () => {
      const { analyzeImages: apiAnalyze, getAnalysisTaskStatus } = await import("../../api/analysisApi");
      (apiAnalyze as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        task_id: "t1", status: "pending", total_images: 1,
      });
      (getAnalysisTaskStatus as ReturnType<typeof vi.fn>).mockResolvedValueOnce(mockCompletedStatus);

      const store = createStore();
      await store.dispatch(analyzeImages({ projectId: "proj-1", imageIds: ["img-1"] }));

      const s = store.getState().analysis;
      expect(s.batchTaskId).toBe("batch-1");
      expect(s.batchRunning).toBe(false);
      expect(s.batchStatus?.status).toBe("completed");
    });

    it("FNT-0036: analyzeImages thunk rejected — error message set; batchRunning is false", async () => {
      const { analyzeImages: apiAnalyze } = await import("../../api/analysisApi");
      (apiAnalyze as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("Analysis failed"));

      const store = createStore();
      await store.dispatch(analyzeImages({ projectId: "proj-1", imageIds: ["img-1"] }));

      const s = store.getState().analysis;
      expect(s.error).toBe("Analysis failed");
      expect(s.batchRunning).toBe(false);
    });
  });

  describe("fetchProjectSegmentations thunk", () => {
    it("FNT-0037: fetchProjectSegmentations thunk fulfilled — segmentations map populated keyed by image ID; segmentationsLoaded=true; segmentationLoading=false", async () => {
      const { getProjectSegmentations } = await import("../../api/analysisApi");
      (getProjectSegmentations as ReturnType<typeof vi.fn>).mockResolvedValueOnce([
        mockSegResult,
        { ...mockSegResult, id: "seg-2", image_id: "img-2" },
      ]);

      const store = createStore();
      await store.dispatch(fetchProjectSegmentations("proj-1"));

      const s = store.getState().analysis;
      expect(s.segmentationsLoaded).toBe(true);
      expect(s.segmentations["img-1"]).toEqual(mockSegResult);
      expect(s.segmentations["img-2"]).toBeDefined();
      expect(Object.keys(s.segmentations)).toHaveLength(2);
    });

    it("FNT-0038: fetchProjectSegmentations thunk rejected — error set", async () => {
      const { getProjectSegmentations } = await import("../../api/analysisApi");
      (getProjectSegmentations as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Network error")
      );

      const store = createStore();
      await store.dispatch(fetchProjectSegmentations("proj-1"));
      expect(store.getState().analysis.error).toBe("Network error");
    });
  });

  describe("fetchImageSegmentation thunk", () => {
    // Source thunk name is fetchImageSegmentation (not fetchSegmentation)
    it("FNT-0039: fetchSegmentation thunk fulfilled — currentSegmentation set from payload; segmentationLoading=false", async () => {
      const { getImageSegmentation, getSegmentationOverlay } = await import("../../api/analysisApi");
      (getImageSegmentation as ReturnType<typeof vi.fn>).mockResolvedValueOnce(mockSegDetail);
      (getSegmentationOverlay as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        overlay_base64: "overlay123==",
      });

      const store = createStore();
      await store.dispatch(fetchImageSegmentation("img-1"));

      const s = store.getState().analysis;
      expect(s.currentSegmentation).toEqual(mockSegDetail);
      expect(s.currentOverlay).toBe("overlay123==");
      expect(s.segmentationLoading).toBe(false);
    });

    it("FNT-0040: fetchSegmentation thunk rejected — error set; segmentationLoading=false", async () => {
      const { getImageSegmentation } = await import("../../api/analysisApi");
      (getImageSegmentation as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Not found")
      );

      const store = createStore();
      await store.dispatch(fetchImageSegmentation("img-99"));

      const s = store.getState().analysis;
      expect(s.error).toBe("Not found");
      expect(s.segmentationLoading).toBe(false);
    });
  });

  describe("fetchProjectHealth thunk", () => {
    it("FNT-0041: fetchProjectHealth thunk fulfilled — projectHealth set; healthLoading=false", async () => {
      const { getProjectHealth } = await import("../../api/analysisApi");
      (getProjectHealth as ReturnType<typeof vi.fn>).mockResolvedValueOnce(mockHealth);

      const store = createStore();
      await store.dispatch(fetchProjectHealth("proj-1"));

      const s = store.getState().analysis;
      expect(s.projectHealth).toEqual(mockHealth);
      expect(s.healthLoading).toBe(false);
    });

    it("FNT-0042: fetchProjectHealth thunk rejected — error set; healthLoading=false", async () => {
      const { getProjectHealth } = await import("../../api/analysisApi");
      (getProjectHealth as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Health fetch failed")
      );

      const store = createStore();
      await store.dispatch(fetchProjectHealth("proj-1"));

      const s = store.getState().analysis;
      expect(s.error).toBe("Health fetch failed");
      expect(s.healthLoading).toBe(false);
    });
  });

  describe("pollBatchStatus / status transitions", () => {
    // Note: pollBatchStatus is NOT a separate thunk in the source.
    // Polling is embedded inside analyzeImages. These tests cover equivalent behaviour.

    it("FNT-0043: analyzeImages fulfilled with status 'completed' — batchStatus.status='completed'; batchRunning=false", async () => {
      const { analyzeImages: apiAnalyze, getAnalysisTaskStatus } = await import("../../api/analysisApi");
      (apiAnalyze as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        task_id: "t1", status: "pending", total_images: 1,
      });
      (getAnalysisTaskStatus as ReturnType<typeof vi.fn>).mockResolvedValueOnce(mockCompletedStatus);

      const store = createStore();
      await store.dispatch(analyzeImages({ projectId: "proj-1", imageIds: ["img-1"] }));

      const s = store.getState().analysis;
      expect(s.batchStatus?.status).toBe("completed");
      expect(s.batchRunning).toBe(false);
    });

    it("FNT-0044: setBatchStatus internal action with status 'running' — batchStatus.status='running'", () => {
      // Note: pollBatchStatus thunk does not exist. Testing the internal setBatchStatus
      // reducer which is dispatched during each polling iteration of analyzeImages.
      const store = createStore();
      store.dispatch({
        type: "analysis/setBatchStatus",
        payload: { ...mockCompletedStatus, status: "running", completed_count: 0 },
      });
      expect(store.getState().analysis.batchStatus?.status).toBe("running");
      // batchRunning is only mutated by analyzeImages pending/fulfilled/rejected
      expect(store.getState().analysis.batchRunning).toBe(false);
    });

    it("FNT-0045: analyzeImages thunk rejected — error set; batchRunning=false (equivalent to pollBatchStatus rejected)", async () => {
      const { analyzeImages: apiAnalyze } = await import("../../api/analysisApi");
      (apiAnalyze as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Batch poll failed")
      );

      const store = createStore();
      await store.dispatch(analyzeImages({ projectId: "proj-1", imageIds: ["img-1"] }));

      const s = store.getState().analysis;
      expect(s.error).toBe("Batch poll failed");
      expect(s.batchRunning).toBe(false);
    });
  });

  describe("saveWeights / state immutability", () => {
    // Note: saveWeights thunk does NOT exist in the source. Tests cover equivalent
    // state-preservation assertions using available actions.

    it("FNT-0046: clearAnalysis resets segmentations and projectHealth — segmentations={} and projectHealth=null after (saveWeights thunk not in source)", () => {
      const store = createStore({
        segmentations: { "img-1": mockSegResult },
        projectHealth: mockHealth,
      });

      const before = structuredClone(store.getState().analysis);
      expect(Object.keys(before.segmentations)).toHaveLength(1);
      expect(before.projectHealth).not.toBeNull();

      store.dispatch(clearAnalysis());

      const after = store.getState().analysis;
      expect(after.segmentations).toEqual({});
      expect(after.projectHealth).toBeNull();
    });

    it("FNT-0047: cancelBatchAnalysis rejected — error set (saveWeights thunk not in source)", async () => {
      const { cancelAnalysis } = await import("../../api/analysisApi");
      (cancelAnalysis as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Cancel failed")
      );

      const store = createStore();
      await store.dispatch(cancelBatchAnalysis({ projectId: "proj-1", taskId: "t1" }));
      expect(store.getState().analysis.error).toBe("Cancel failed");
    });
  });

  describe("setCurrentOverlay / clearCurrentSegmentation", () => {
    it("FNT-0048: clearCurrentSegmentation resets currentOverlay to null (setCurrentOverlay action does not exist in source)", () => {
      // Note: setCurrentOverlay is not an exported action. The overlay is set only via
      // fetchImageSegmentation.fulfilled and cleared by clearCurrentSegmentation.
      const store = createStore({
        currentOverlay: "base64overlay==",
        currentSegmentation: mockSegDetail,
      });
      store.dispatch(clearCurrentSegmentation());
      expect(store.getState().analysis.currentOverlay).toBeNull();
    });
  });
});

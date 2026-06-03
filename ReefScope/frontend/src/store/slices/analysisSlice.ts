import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import * as analysisApi from "../../api/analysisApi";
import { deleteImage, syncAnalyzedCount } from "./projectSlice";
import { fetchNotifications } from "./notificationsSlice";
import type {
  BatchTaskStatus,
  ProjectHealthSummary,
  SegmentationResult,
  SegmentationDetail,
} from "../../types/analysis";
import { POLL_INTERVAL_MS } from "../../utils/constants";

interface AnalysisState {
  // Batch analysis
  batchTaskId: string | null;
  batchStatus: BatchTaskStatus | null;
  batchRunning: boolean;

  // Segmentations indexed by image_id
  segmentations: Record<string, SegmentationResult>;
  segmentationsLoaded: boolean;

  // Current image segmentation detail
  currentSegmentation: SegmentationDetail | null;
  currentOverlay: string | null; // base64 PNG
  segmentationLoading: boolean;

  // Project health
  projectHealth: ProjectHealthSummary | null;
  healthLoading: boolean;

  error: string | null;
}

const initialState: AnalysisState = {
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

// Submit batch analysis and poll until complete
export const analyzeImages = createAsyncThunk(
  "analysis/analyzeImages",
  async (
    {
      projectId,
      imageIds,
      mode,
    }: { projectId: string; imageIds: string[]; mode?: string },
    { dispatch }
  ) => {
    const submit = await analysisApi.analyzeImages(projectId, imageIds, mode);
    const taskId = submit.task_id;

    // Poll until done
    let status: BatchTaskStatus;
    do {
      await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
      status = await analysisApi.getAnalysisTaskStatus(projectId, taskId);
      dispatch(analysisSlice.actions.setBatchStatus(status));
    } while (status.status === "pending" || status.status === "running");

    // Refresh notifications so bell badge reflects new alerts immediately
    dispatch(fetchNotifications());

    return status;
  }
);

export const cancelBatchAnalysis = createAsyncThunk(
  "analysis/cancelBatch",
  async ({ projectId, taskId }: { projectId: string; taskId: string }) => {
    await analysisApi.cancelAnalysis(projectId, taskId);
  }
);

export const fetchProjectSegmentations = createAsyncThunk(
  "analysis/fetchProjectSegmentations",
  async (projectId: string, { dispatch }) => {
    const result = await analysisApi.getProjectSegmentations(projectId);
    dispatch(syncAnalyzedCount({ projectId, count: result.length }));
    return result;
  }
);

export const fetchImageSegmentation = createAsyncThunk(
  "analysis/fetchImageSegmentation",
  async (imageId: string) => {
    const [seg, overlay] = await Promise.all([
      analysisApi.getImageSegmentation(imageId),
      analysisApi.getSegmentationOverlay(imageId),
    ]);
    return { segmentation: seg, overlay: overlay.overlay_base64 };
  }
);

export const fetchProjectHealth = createAsyncThunk(
  "analysis/fetchProjectHealth",
  async (projectId: string) => {
    return await analysisApi.getProjectHealth(projectId);
  }
);

const analysisSlice = createSlice({
  name: "analysis",
  initialState,
  reducers: {
    clearError(state) {
      state.error = null;
    },
    clearCurrentSegmentation(state) {
      state.currentSegmentation = null;
      state.currentOverlay = null;
    },
    clearAnalysis() {
      return { ...initialState };
    },
    clearBatchStatus(state) {
      state.batchStatus = null;
      state.batchRunning = false;
      state.batchTaskId = null;
    },
    setBatchStatus(state, action: { payload: BatchTaskStatus }) {
      state.batchStatus = action.payload;
    },
  },
  extraReducers: (builder) => {
    // analyzeImages
    builder
      .addCase(analyzeImages.pending, (state) => {
        state.batchRunning = true;
        state.batchStatus = null;
        state.batchTaskId = null;
        state.error = null;
      })
      .addCase(analyzeImages.fulfilled, (state, action) => {
        state.batchRunning = false;
        state.batchStatus = action.payload;
        state.batchTaskId = action.payload.task_id;
      })
      .addCase(analyzeImages.rejected, (state, action) => {
        state.batchRunning = false;
        state.error = action.error.message ?? "Analysis failed";
      });

    // cancelBatchAnalysis
    builder.addCase(cancelBatchAnalysis.rejected, (state, action) => {
      state.error = action.error.message ?? "Cancel failed";
    });

    // fetchProjectSegmentations
    builder
      .addCase(fetchProjectSegmentations.pending, (state) => {
        state.segmentationsLoaded = false;
      })
      .addCase(fetchProjectSegmentations.fulfilled, (state, action) => {
        state.segmentationsLoaded = true;
        const map: Record<string, SegmentationResult> = {};
        for (const seg of action.payload) {
          map[seg.image_id] = seg;
        }
        state.segmentations = map;
      })
      .addCase(fetchProjectSegmentations.rejected, (state, action) => {
        state.segmentationsLoaded = true;
        state.error =
          action.error.message ?? "Failed to load segmentations";
      });

    // fetchImageSegmentation
    builder
      .addCase(fetchImageSegmentation.pending, (state) => {
        state.segmentationLoading = true;
        state.error = null;
      })
      .addCase(fetchImageSegmentation.fulfilled, (state, action) => {
        state.segmentationLoading = false;
        state.currentSegmentation = action.payload.segmentation;
        state.currentOverlay = action.payload.overlay;
      })
      .addCase(fetchImageSegmentation.rejected, (state, action) => {
        state.segmentationLoading = false;
        state.error =
          action.error.message ?? "Failed to load segmentation";
      });

    // deleteImage — remove stale segmentation so analyzedImageIds stays accurate
    builder.addCase(deleteImage.fulfilled, (state, action) => {
      const { imageId } = action.payload;
      delete state.segmentations[imageId];
    });

    // fetchProjectHealth
    builder
      .addCase(fetchProjectHealth.pending, (state) => {
        state.healthLoading = true;
        state.error = null;
      })
      .addCase(fetchProjectHealth.fulfilled, (state, action) => {
        state.healthLoading = false;
        state.projectHealth = action.payload;
      })
      .addCase(fetchProjectHealth.rejected, (state, action) => {
        state.healthLoading = false;
        state.error = action.error.message ?? "Failed to load health data";
      });
  },
});

export const {
  clearError,
  clearCurrentSegmentation,
  clearAnalysis,
  clearBatchStatus,
} = analysisSlice.actions;

export default analysisSlice.reducer;

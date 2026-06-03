import { createAsyncThunk, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import * as api from "../../api/inferenceApi";
import type {
  InferenceMode,
  InferenceResult,
  ModelStatus,
} from "../../types/inference";
import { POLL_INTERVAL_MS } from "../../utils/constants";

interface InferenceState {
  modelStatus: ModelStatus | null;
  modelLoading: boolean;

  previewUrl: string | null;
  mode: InferenceMode;
  taskId: string | null;
  progress: number;
  status: "idle" | "uploading" | "processing" | "completed" | "failed";
  result: InferenceResult | null;
  error: string | null;
}

const initialState: InferenceState = {
  modelStatus: null,
  modelLoading: false,

  previewUrl: null,
  mode: "offline",
  taskId: null,
  progress: 0,
  status: "idle",
  result: null,
  error: null,
};

export const fetchModelStatus = createAsyncThunk(
  "inference/fetchModelStatus",
  () => api.getModelStatus()
);

export const loadModel = createAsyncThunk(
  "inference/loadModel",
  (modelId?: string) => api.loadModel(modelId)
);

export const runInference = createAsyncThunk(
  "inference/run",
  async (args: { file: File; mode: InferenceMode }, { dispatch }) => {
    const { task_id } = await api.submitInference(args.file, args.mode);
    dispatch(inferenceSlice.actions.setTaskId(task_id));

    return new Promise<InferenceResult>((resolve, reject) => {
      const interval = setInterval(async () => {
        try {
          const taskStatus = await api.getTaskStatus(task_id);
          dispatch(inferenceSlice.actions.setProgress(taskStatus.progress));

          if (taskStatus.status === "completed" && taskStatus.result) {
            clearInterval(interval);
            resolve(taskStatus.result as InferenceResult);
          } else if (taskStatus.status === "failed") {
            clearInterval(interval);
            reject(new Error(taskStatus.error || "Inference failed"));
          }
        } catch (err) {
          clearInterval(interval);
          reject(err);
        }
      }, POLL_INTERVAL_MS);
    });
  }
);

const inferenceSlice = createSlice({
  name: "inference",
  initialState,
  reducers: {
    setPreviewUrl(state, action: PayloadAction<string | null>) {
      state.previewUrl = action.payload;
      state.result = null;
      state.status = "idle";
      state.error = null;
    },
    setMode(state, action: PayloadAction<InferenceMode>) {
      state.mode = action.payload;
    },
    setTaskId(state, action: PayloadAction<string>) {
      state.taskId = action.payload;
    },
    setProgress(state, action: PayloadAction<number>) {
      state.progress = action.payload;
      if (state.status === "uploading") {
        state.status = "processing";
      }
    },
    resetInference(state) {
      Object.assign(state, initialState);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchModelStatus.fulfilled, (state, action) => {
        state.modelStatus = action.payload;
      })
      .addCase(loadModel.pending, (state) => {
        state.modelLoading = true;
      })
      .addCase(loadModel.fulfilled, (state) => {
        state.modelLoading = false;
        if (state.modelStatus) {
          state.modelStatus.loaded = true;
        }
      })
      .addCase(loadModel.rejected, (state) => {
        state.modelLoading = false;
      })
      .addCase(runInference.pending, (state) => {
        state.status = "uploading";
        state.progress = 0;
        state.error = null;
        state.result = null;
      })
      .addCase(runInference.fulfilled, (state, action) => {
        state.status = "completed";
        state.progress = 1;
        state.result = action.payload;
      })
      .addCase(runInference.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.error.message || "Unknown error";
      });
  },
});

export const { setPreviewUrl, setMode, resetInference } =
  inferenceSlice.actions;
export default inferenceSlice.reducer;

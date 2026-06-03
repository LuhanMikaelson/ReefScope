import client from "./client";
import type {
  InferenceMode,
  InferenceTaskStatus,
  ModelStatus,
} from "../types/inference";

export async function getModelStatus(): Promise<ModelStatus> {
  const { data } = await client.get("/inference/model/status");
  return data;
}

export async function loadModel(
  modelId?: string
): Promise<{ status: string; model_id: string }> {
  const { data } = await client.post("/inference/model/load", null, {
    params: modelId ? { model_id: modelId } : {},
    timeout: 300000, // model download can take a while
  });
  return data;
}

export async function submitInference(
  file: File,
  mode: InferenceMode = "offline"
): Promise<{ task_id: string; status: string }> {
  const formData = new FormData();
  formData.append("file", file);
  const { data } = await client.post(
    `/inference/run?mode=${mode}`,
    formData,
    {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 0,
    }
  );
  return data;
}

export async function getTaskStatus(
  taskId: string
): Promise<InferenceTaskStatus> {
  const { data } = await client.get(`/inference/task/${taskId}`);
  return data;
}

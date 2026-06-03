import client from "./client";
import type {
  AnalyzeSubmitResponse,
  BatchTaskStatus,
  ImageHealthScore,
  ProjectHealthSummary,
  SegmentationDetail,
  SegmentationResult,
} from "../types/analysis";

export async function analyzeImages(
  projectId: string,
  imageIds: string[],
  mode: string = "offline"
): Promise<AnalyzeSubmitResponse> {
  const { data } = await client.post(`/projects/${projectId}/analyze`, {
    image_ids: imageIds,
    mode,
  });
  return data;
}

export async function getAnalysisTaskStatus(
  projectId: string,
  taskId: string
): Promise<BatchTaskStatus> {
  const { data } = await client.get(
    `/projects/${projectId}/analyze/task/${taskId}`
  );
  return data;
}

export async function cancelAnalysis(
  projectId: string,
  taskId: string
): Promise<void> {
  await client.post(`/projects/${projectId}/analyze/cancel/${taskId}`);
}

export async function getProjectSegmentations(
  projectId: string
): Promise<SegmentationResult[]> {
  const { data } = await client.get(`/projects/${projectId}/segmentations`);
  return data;
}

export async function getImageSegmentation(
  imageId: string
): Promise<SegmentationDetail> {
  const { data } = await client.get(`/segmentations/${imageId}`);
  return data;
}

export async function getSegmentationOverlay(
  imageId: string
): Promise<{ overlay_base64: string }> {
  const { data } = await client.get(`/segmentations/${imageId}/overlay`);
  return data;
}

export async function getProjectHealth(
  projectId: string
): Promise<ProjectHealthSummary> {
  const { data } = await client.get(`/projects/${projectId}/health`);
  return data;
}

export async function getImageHealth(
  projectId: string,
  imageId: string
): Promise<ImageHealthScore> {
  const { data } = await client.get(
    `/projects/${projectId}/health/${imageId}`
  );
  return data;
}

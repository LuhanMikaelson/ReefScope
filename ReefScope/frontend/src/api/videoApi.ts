import client from "./client";
import type {
  VideoDetail,
  VideoListItem,
  VideoTaskStatus,
  VideoUploadResult,
} from "../types/project";

export async function uploadVideo(
  projectId: string,
  file: File,
  sampleFps: number = 1.0
): Promise<VideoUploadResult> {
  const formData = new FormData();
  formData.append("file", file);
  const { data } = await client.post<VideoUploadResult>(
    `/projects/${projectId}/videos?sample_fps=${sampleFps}`,
    formData,
    {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 300_000, // 5 min for large files
    }
  );
  return data;
}

export async function listVideos(
  projectId: string
): Promise<{ videos: VideoListItem[]; total: number }> {
  const { data } = await client.get<{ videos: VideoListItem[]; total: number }>(
    `/projects/${projectId}/videos`
  );
  return data;
}

export async function getVideo(videoId: string): Promise<VideoDetail> {
  const { data } = await client.get<VideoDetail>(`/videos/${videoId}`);
  return data;
}

export async function getVideoStatus(videoId: string): Promise<VideoTaskStatus> {
  const { data } = await client.get<VideoTaskStatus>(`/videos/${videoId}/status`);
  return data;
}

export async function analyzeVideos(
  videoIds: string[],
  inferenceMode: "offline" | "online" = "offline"
): Promise<{ task_ids: Record<string, string> }> {
  const { data } = await client.post<{ task_ids: Record<string, string> }>(
    "/videos/analyze",
    { video_ids: videoIds, inference_mode: inferenceMode }
  );
  return data;
}

export async function getVideoObjectUrl(
  videoId: string,
  type: "original" | "segmented"
): Promise<string> {
  const path = type === "original"
    ? `/videos/${videoId}/original`
    : `/videos/${videoId}/download`;
  const { data } = await client.get<Blob>(path, { responseType: "blob" });
  return URL.createObjectURL(data);
}

export async function downloadVideo(videoId: string): Promise<void> {
  const { data, headers } = await client.get<Blob>(`/videos/${videoId}/download`, {
    responseType: "blob",
  });
  const url = URL.createObjectURL(data);
  const a = document.createElement("a");
  a.href = url;
  const disposition = headers["content-disposition"] ?? "";
  const match = disposition.match(/filename="?([^"]+)"?/);
  a.download = match?.[1] ?? "segmented.mp4";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function deleteVideo(videoId: string): Promise<void> {
  await client.delete(`/videos/${videoId}`);
}

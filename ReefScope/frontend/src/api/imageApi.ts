import client from "./client";
import type {
  ImageDetail,
  ImageListItem,
  UploadResult,
} from "../types/project";

export async function uploadImages(
  projectId: string,
  files: File[]
): Promise<UploadResult[]> {
  const formData = new FormData();
  files.forEach((f) => formData.append("files", f));
  const { data } = await client.post(
    `/projects/${projectId}/images`,
    formData,
    {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 120_000,
    }
  );
  return data;
}

export async function listImages(
  projectId: string
): Promise<{ images: ImageListItem[]; total: number }> {
  const { data } = await client.get(`/projects/${projectId}/images`);
  return data;
}

export async function getImage(imageId: string): Promise<ImageDetail> {
  const { data } = await client.get(`/images/${imageId}`);
  return data;
}

export async function updateImageMetadata(
  imageId: string,
  body: {
    metadata_json?: Record<string, unknown> | null;
    ph?: number | null;
    temperature?: number | null;
  }
): Promise<ImageDetail> {
  const { data } = await client.put(`/images/${imageId}`, body);
  return data;
}

export async function deleteImage(imageId: string): Promise<void> {
  await client.delete(`/images/${imageId}`);
}

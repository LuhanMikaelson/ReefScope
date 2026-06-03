import client from "./client";
import type {
  ApplyMetadataRequest,
  ApplyMetadataResponse,
  DeleteSummary,
  InheritedMetadata,
  Project,
  ProjectAncestor,
  ProjectCreate,
  ProjectExportData,
  ProjectImportResponse,
  ProjectUpdate,
} from "../types/project";

export async function createProject(data: ProjectCreate): Promise<Project> {
  const { data: result } = await client.post("/projects", data);
  return result;
}

export async function listProjects(
  parentId?: string
): Promise<{ projects: Project[]; total: number }> {
  const params = parentId ? { parent_id: parentId } : {};
  const { data } = await client.get("/projects", { params });
  return data;
}

export async function getProject(id: string): Promise<Project> {
  const { data } = await client.get(`/projects/${id}`);
  return data;
}

export async function getProjectChildren(
  id: string
): Promise<{ projects: Project[]; total: number }> {
  const { data } = await client.get(`/projects/${id}/children`);
  return data;
}

export async function getAncestors(id: string): Promise<ProjectAncestor[]> {
  const { data } = await client.get(`/projects/${id}/ancestors`);
  return data;
}

export async function getInheritedMetadata(
  id: string
): Promise<InheritedMetadata> {
  const { data } = await client.get(`/projects/${id}/inherited-metadata`);
  return data;
}

export async function updateProject(
  id: string,
  data: ProjectUpdate
): Promise<Project> {
  const { data: result } = await client.put(`/projects/${id}`, data);
  return result;
}

export async function deleteProject(id: string): Promise<DeleteSummary> {
  const { data } = await client.delete(`/projects/${id}`);
  return data;
}

export async function exportProject(
  projectId: string,
  includeSubprojectIds?: string[]
): Promise<ProjectExportData> {
  const params: Record<string, string> = {};
  if (includeSubprojectIds && includeSubprojectIds.length > 0) {
    params.include_subproject_ids = includeSubprojectIds.join(",");
  }
  const { data } = await client.get(`/projects/${projectId}/export`, {
    params,
    timeout: 300_000,
  });
  return data;
}

export async function importProject(
  data: ProjectExportData,
  parentId?: string
): Promise<ProjectImportResponse> {
  const payload = { ...data, parent_id: parentId ?? null };
  const { data: result } = await client.post("/projects/import", payload, {
    timeout: 300_000, // 5 min for large imports
  });
  return result;
}

export async function uploadProjectThumbnail(
  projectId: string,
  file: File
): Promise<Project> {
  const formData = new FormData();
  formData.append("file", file);
  const { data } = await client.post(
    `/projects/${projectId}/thumbnail`,
    formData,
    { headers: { "Content-Type": "multipart/form-data" } }
  );
  return data;
}

export async function applyMetadataToSamples(
  projectId: string,
  options: ApplyMetadataRequest
): Promise<ApplyMetadataResponse> {
  const { data } = await client.post(
    `/projects/${projectId}/apply-metadata`,
    options
  );
  return data;
}

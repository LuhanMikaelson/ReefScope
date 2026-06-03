import client from "./client";
import type {
  ExportFormat,
  ReportExistingCheck,
  ReportGenerateRequest,
  ReportListItem,
  ReportResponse,
} from "../types/report";

export async function generateReport(
  projectId: string,
  request: ReportGenerateRequest
): Promise<ReportResponse> {
  const { data } = await client.post(
    `/projects/${projectId}/reports/generate`,
    request
  );
  return data;
}

export async function checkExistingReport(
  projectId: string,
  reportType: string
): Promise<ReportExistingCheck> {
  const { data } = await client.get(
    `/projects/${projectId}/reports/check`,
    { params: { report_type: reportType } }
  );
  return data;
}

export async function listReports(
  projectId: string
): Promise<ReportListItem[]> {
  const { data } = await client.get(`/projects/${projectId}/reports`);
  return data;
}

export async function getReport(reportId: string): Promise<ReportResponse> {
  const { data } = await client.get(`/reports/${reportId}`);
  return data;
}

export async function exportReport(
  reportId: string,
  format: ExportFormat
): Promise<Blob> {
  const { data } = await client.get(`/reports/${reportId}/export/${format}`, {
    responseType: "blob",
  });
  return data;
}

export async function getImageReport(
  projectId: string,
  imageId: string
): Promise<Record<string, unknown>> {
  const { data } = await client.get(
    `/projects/${projectId}/reports/image/${imageId}`
  );
  return data;
}

export async function deleteReport(reportId: string): Promise<void> {
  await client.delete(`/reports/${reportId}`);
}

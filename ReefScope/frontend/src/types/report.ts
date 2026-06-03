export type ReportType = "image" | "subproject" | "project";
export type ExportFormat = "pdf" | "csv" | "json";

export interface ReportContentSection {
  title: string;
  section_type: string;
  data: Record<string, unknown> | unknown[] | string;
}

export interface ReportContent {
  report_type: ReportType;
  project_name: string;
  project_id: string;
  generated_at: string;
  sections: ReportContentSection[];
  summary: Record<string, unknown>;
  filters_applied: Record<string, unknown>;
}

// is the full database record 
// it wraps ReportContent and adds database fields: 
export interface ReportResponse {
  id: string;
  project_id: string;
  user_id: string;
  report_type: ReportType;
  content: ReportContent;
  format: string;
  metadata_json: Record<string, unknown> | null;
  generated_at: string;
}

export interface ReportListItem {
  id: string;
  report_type: ReportType;
  generated_at: string;
  filters_summary: string | null;
  tag?: string;
}

// avoids duplicate reports
export interface ReportExistingCheck {
  exists: boolean;
  report_id: string | null;
  generated_at: string | null;
}

// request to backend to generate a report
export interface ReportGenerateRequest {
  report_type: ReportType;
  image_id?: string;
  image_ids?: string[];
  date_range_start?: string;
  date_range_end?: string;
  included_subproject_ids?: string[];
  metric_filters?: string[];
  video_ids?: string[];
}

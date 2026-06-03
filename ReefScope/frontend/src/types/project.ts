// A "project" is the central organisational unit of the app 
// everything else (images, reports, analysis) lives inside a project.

export interface GeoLocation {
  type: "Point";
  coordinates: [number, number]; // [lng, lat]
  name?: string; // Human-readable place name (from search or reverse geocoding)
}

export interface DateRange {
  start: string; // ISO date string
  end: string;
}

// Project has 16 fields 
export interface Project {
  id: string;
  user_id: string;
  parent_id: string | null; // Project structure is hierarchical. A project can have sub-projects.
  name: string;
  description: string | null;
  location: GeoLocation | null;
  ph: number | null;
  temperature: number | null;
  date_range: DateRange | null;
  health_scoring_enabled: boolean; // Optional feature 
  weights: Record<string, number> | null; // User can costomize 
  image_count: number; // Computed field , not stored in DB
  analyzed_count: number; // Computed field — number of images with segmentation results
  video_count: number; // Computed field — total videos in project
  analyzed_video_count: number; // Computed field — videos with completed analysis
  children_count: number; // Computed field , not stored in DB
  cover_thumbnail: string | null;
  created_at: string;
  updated_at: string;
}

// To create a new project
export interface ProjectCreate {
  name: string; // required, other fields are optional
  parent_id?: string | null;
  description?: string | null;
  location?: GeoLocation | null;
  ph?: number | null;
  temperature?: number | null;
  date_range?: DateRange | null;
  health_scoring_enabled?: boolean;
  weights?: Record<string, number> | null;
}

// To update an existing project
export interface ProjectUpdate {
  name?: string; // even the name is optional in update
  description?: string | null;
  location?: GeoLocation | null;
  ph?: number | null;
  temperature?: number | null;
  date_range?: DateRange | null;
  health_scoring_enabled?: boolean;
  weights?: Record<string, number> | null;
}

// breadcrumb navigation. when the user is deep in hierarchy
export interface ProjectAncestor {
  id: string;
  name: string;
  parent_id: string | null;
}

export interface DeleteSummary {
  deleted_projects: number;
  deleted_images: number;
}

// if a subproject doesn't have its own scientific metadata set, it inherits it from its parent.
export interface InheritedMetadata {
  location: GeoLocation | null;
  ph: number | null;
  temperature: number | null;
  date_range: DateRange | null;
}

export interface ImageListItem {
  id: string;
  filename: string;
  size: number;
  dimensions: { width: number; height: number };
  thumbnail_base64: string; // preview thumbnail to show in the image list
  ph: number | null;
  temperature: number | null;
  uploaded_at: string;
}

export interface ImageDetail {
  id: string;
  project_id: string; // which project this image belongs to
  filename: string;
  size: number;
  dimensions: { width: number; height: number };
  metadata_json: Record<string, unknown> | null; //original metadata extracted from image EXIF, stored as JSON.
  ph: number | null;
  temperature: number | null;
  image_base64: string; // full image as a text string.
  uploaded_at: string;
}

// request to apply metadata to all images/subprojects under a project.
export interface ApplyMetadataRequest {
  apply_ph: boolean;
  apply_temperature: boolean;
  include_children: boolean;
}
// response says how many images were updated.
export interface ApplyMetadataResponse {
  updated_count: number;
}

// after user uploads an image, the backend responds with this info about the uploaded image.
export interface UploadResult {
  id: string;
  project_id: string;
  filename: string;
  size: number;
  dimensions: { width: number; height: number };
  uploaded_at: string;
}

// ── Export types ──

export interface ExportImageData {
  id: string;
  filename: string;
  size: number;
  dimensions: Record<string, number>;
  metadata_json: Record<string, unknown> | null;
  image_base64: string;
  uploaded_at: string;
}

export interface ExportVideoData {
  id: string;
  filename: string;
  size: number;
  sample_fps: number;
  original_fps: number | null;
  duration_seconds: number | null;
  total_frames: number | null;
  sampled_frame_count: number | null;
  aggregate_class_stats: Record<string, unknown> | null;
  status: string;
  uploaded_at: string;
  processed_at: string | null;
  video_base64: string;
  output_base64: string | null;
}

export interface ExportSegmentationData {
  id: string;
  image_id: string;
  coverage: Record<string, number>;
  class_distribution: Array<Record<string, unknown>>;
  inference_mode: string;
  processing_time: number;
  analyzed_at: string;
}

export interface ExportReportData {
  id: string;
  report_type: string;
  content: Record<string, unknown>;
  format: string;
  metadata_json: Record<string, unknown> | null;
  generated_at: string;
}

export interface ExportProjectNode {
  id: string;
  name: string;
  parent_id: string | null;
  location: Record<string, unknown> | null;
  ph: number | null;
  temperature: number | null;
  date_range: Record<string, string> | null;
  health_scoring_enabled: boolean;
  weights: Record<string, number> | null;
  image_count: number;
  created_at: string;
  updated_at: string;
  images: ExportImageData[];
  segmentations: ExportSegmentationData[];
  reports: ExportReportData[];
  videos: ExportVideoData[];
  children: ExportProjectNode[];
}

export interface ProjectExportData {
  version: string;
  app: string;
  exported_at: string;
  root: ExportProjectNode;
}

// ── Import types ──

export interface ImportedEntityCounts {
  projects: number;
  images: number;
  segmentations: number;
  reports: number;
}

export interface ProjectImportResponse {
  root_project_id: string;
  counts: ImportedEntityCounts;
}

export interface ImportValidationResult {
  valid: boolean;
  error?: string;
  manifest?: {
    version: string;
    app: string;
    exported_at: string;
    root_project: string;
    totals: ImportedEntityCounts;
  };
}

// ── Video ──────────────────────────────────────────────────────────────────

export interface VideoListItem {
  id: string;
  filename: string;
  size: number;
  sample_fps: number;
  original_fps: number | null;
  duration_seconds: number | null;
  sampled_frame_count: number | null;
  status: "uploaded" | "pending" | "running" | "completed" | "failed";
  task_id: string | null;
  uploaded_at: string;
  processed_at: string | null;
}

export interface VideoDetail extends VideoListItem {
  project_id: string;
  aggregate_class_stats: Record<string, { name: string; mean_percentage: number }> | null;
  output_available: boolean;
}

export interface VideoUploadResult {
  id: string;
  project_id: string;
  filename: string;
  size: number;
  sample_fps: number;
  task_id: string | null;
  status: string;
  uploaded_at: string;
}

export interface VideoTaskStatus {
  video_id: string;
  status: "pending" | "running" | "completed" | "failed";
  progress: number;
  error: string | null;
}

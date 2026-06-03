//the AI analysis engine 
// when a user asks the system to analyse an image, this is the pipeline that handles it.

//These are the raw outputs of the AI model.
export interface ClassStat {
  name: string;
  pixel_count: number;
  percentage: number;
}

// What comes back when the analysis is done. includes the overlay image, label map, and class stats.
export interface InferenceResult {
  overlay_base64: string;
  label_map_base64: string;
  class_stats: Record<number, ClassStat>; // key is AI model's internal class ID. should be a numebr not a string.
  image_width: number;
  image_height: number;
}

export interface InferenceTaskStatus {
  task_id: string;
  status: "pending" | "running" | "completed" | "failed";
  progress: number; // frontend shows a progress bar
  error?: string;
  result?: InferenceResult; // embedded directly in the status object so you don't need a second API call to fetch it.
}

// Info about the AI model itself
export interface ModelStatus {
  loaded: boolean;
  model_id: string | null;
  device: string;
  cache_dir: string;
}

// only on frontend, for UI tracking of inference tasks. not sent to backend.
export type InferenceMode = "online" | "offline";

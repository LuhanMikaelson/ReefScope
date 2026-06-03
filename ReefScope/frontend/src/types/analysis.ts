//It's where raw pixel data becomes coral reef health intelligence.

//the six things the AI measures and that we use to calculate the health score:
//they should be all numbers
export interface EcologicalFactors {
  live_coral: number;
  bleached_coral: number;
  dead_coral: number;
  algae: number;
  cot: number;
  other_organisms: number;
}

// The alarm system
export interface HealthAlert {
  level: "critical" | "warning";
  type: "bleaching" | "algae" | "cot";
  message: string;
  value: number;
}

//This is the result of running the full health analysis on a single image.
export interface ImageHealthScore {
  image_id: string;
  score: number;
  grade: "good" | "moderate" | "poor";
  factors: EcologicalFactors;
  alerts: HealthAlert[];
}

//the score for an entire project
export interface ProjectHealthSummary {
  project_id: string;
  mean_score: number;
  grade: "good" | "moderate" | "poor";
  image_count: number;
  analyzed_count: number;
  factors: EcologicalFactors;
  alerts: HealthAlert[];
  score_distribution: { good: number; moderate: number; poor: number };
  image_scores: ImageHealthScore[];
}

//the raw AI output record
export interface SegmentationResult {
  id: string;
  image_id: string;
  user_id: string;
  coverage: Record<string, number>;
  class_distribution: { class_id: number; name: string; percentage: number }[];
  inference_mode: string;
  processing_time: number;
  analyzed_at: string;
}

// the full record including the mask
export interface SegmentationDetail extends SegmentationResult {
  compressed_mask: string;
}

// monitoring a bulk analysis job
export interface BatchTaskStatus {
  task_id: string;
  status: "pending" | "running" | "completed" | "failed";
  progress: number;
  completed_count: number;
  failed_count: number;
  total_count: number;
  errors: { image_id: string; error: string }[];
  results: string[] | null;
}

// the immediate response to starting a batch
export interface AnalyzeSubmitResponse {
  task_id: string;
  status: string;
  total_images: number;
}

/**
 * Frontend mirror of backend health scoring logic.
 * Used for instant client-side health previews from coverage data.
 */

import type {
  EcologicalFactors,
  HealthAlert,
  ImageHealthScore,
} from "../types/analysis";

// Class-to-factor mapping (matches backend health_service.py)
const FACTOR_MAPPING: Record<string, Set<number>> = {
  live_coral: new Set([6, 17, 21, 22, 25, 27, 28, 31, 34, 36]),
  bleached_coral: new Set([4, 16, 19, 33]),
  dead_coral: new Set([3, 20, 23, 32, 37]),
  algae: new Set([10]),
  cot: new Set([38]),
  other_organisms: new Set([9, 11, 24, 26, 29, 30, 35, 39]),
};

export const DEFAULT_WEIGHTS: Record<string, number> = {
  live_coral: 1.0,
  bleached_coral: -0.8,
  dead_coral: -0.6,
  algae: -0.4,
  cot: -1.0,
  other_organisms: 0.2,
};

const ALERT_THRESHOLDS = [
  {
    factor: "bleached_coral" as const,
    threshold: 10.0,
    level: "critical" as const,
    type: "bleaching" as const,
    template: (v: number) =>
      `Bleaching detected: ${v.toFixed(1)}% bleached coral coverage`,
  },
  {
    factor: "algae" as const,
    threshold: 40.0,
    level: "warning" as const,
    type: "algae" as const,
    template: (v: number) =>
      `High algae coverage: ${v.toFixed(1)}% algae-covered substrate`,
  },
  {
    factor: "cot" as const,
    threshold: 0.0,
    level: "critical" as const,
    type: "cot" as const,
    template: (v: number) =>
      `Crown of Thorns detected: ${v.toFixed(1)}% coverage`,
  },
];

export function extractEcologicalFactors(
  coverage: Record<string, number>
): EcologicalFactors {
  const totals: Record<string, number> = {};
  for (const key of Object.keys(FACTOR_MAPPING)) {
    totals[key] = 0;
  }

  for (const [classIdStr, pct] of Object.entries(coverage)) {
    const classId = parseInt(classIdStr, 10);
    for (const [factor, ids] of Object.entries(FACTOR_MAPPING)) {
      if (ids.has(classId)) {
        totals[factor] += pct;
        break;
      }
    }
  }

  return totals as unknown as EcologicalFactors;
}

export function computeHealthScore(
  factors: EcologicalFactors,
  weights?: Record<string, number>
): number {
  const w = weights ?? DEFAULT_WEIGHTS;
  let raw = 50.0;
  raw += factors.live_coral * (w.live_coral ?? 1.0) * 0.5;
  raw += factors.bleached_coral * (w.bleached_coral ?? -0.8) * 0.5;
  raw += factors.dead_coral * (w.dead_coral ?? -0.6) * 0.5;
  raw += factors.algae * (w.algae ?? -0.4) * 0.5;
  raw += factors.cot * (w.cot ?? -1.0) * 0.5;
  raw += factors.other_organisms * (w.other_organisms ?? 0.2) * 0.5;
  return Math.round(Math.max(0, Math.min(100, raw)) * 10) / 10;
}

export function gradeFromScore(score: number): "good" | "moderate" | "poor" {
  if (score >= 70) return "good";
  if (score >= 40) return "moderate";
  return "poor";
}

export function checkAlerts(factors: EcologicalFactors): HealthAlert[] {
  const alerts: HealthAlert[] = [];
  for (const rule of ALERT_THRESHOLDS) {
    const value = factors[rule.factor];
    if (value > rule.threshold) {
      alerts.push({
        level: rule.level,
        type: rule.type,
        message: rule.template(value),
        value: Math.round(value * 10) / 10,
      });
    }
  }
  return alerts;
}

export function assessImageHealth(
  imageId: string,
  coverage: Record<string, number>,
  weights?: Record<string, number>
): ImageHealthScore {
  const factors = extractEcologicalFactors(coverage);
  const score = computeHealthScore(factors, weights);
  const grade = gradeFromScore(score);
  const alerts = checkAlerts(factors);
  return { image_id: imageId, score, grade, factors, alerts };
}

export const GRADE_COLORS: Record<string, string> = {
  good: "#4caf50",
  moderate: "#ff9800",
  poor: "#f44336",
};

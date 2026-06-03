/**
 * Unit tests for frontend health scoring — FNT-0092 through FNT-0102.
 *
 * Source functions:
 *   computeHealthScore  (instructions call it calculateHealthScore / applyWeights)
 *   gradeFromScore      (instructions call it getScoreLabel)
 *   GRADE_COLORS        (instructions call it getScoreColor)
 *   DEFAULT_WEIGHTS
 *   extractEcologicalFactors
 *   checkAlerts
 *   assessImageHealth
 */
import { describe, it, expect } from "vitest";
import {
  computeHealthScore,
  gradeFromScore,
  extractEcologicalFactors,
  checkAlerts,
  assessImageHealth,
  DEFAULT_WEIGHTS,
  GRADE_COLORS,
} from "./healthScoring";
import type { EcologicalFactors } from "../types/analysis";

// ── helpers ────────────────────────────────────────────────────────────────────

function factors(
  live_coral = 0,
  bleached_coral = 0,
  dead_coral = 0,
  algae = 0,
  cot = 0,
  other_organisms = 0
): EcologicalFactors {
  return { live_coral, bleached_coral, dead_coral, algae, cot, other_organisms };
}

// ── score edge-case tests ──────────────────────────────────────────────────────

describe("healthScoring", () => {
  it("FNT-0092: all-live-coral input (live_coral=80, others=0) → score >= 70", () => {
    // raw = 50 + 80*1.0*0.5 = 90
    const score = computeHealthScore(factors(80));
    expect(score).toBeGreaterThanOrEqual(70);
  });

  it("FNT-0093: all-dead-coral input (dead_coral=80, others=0) → score <= 30", () => {
    // raw = 50 + 80*(-0.6)*0.5 = 50 - 24 = 26
    const score = computeHealthScore(factors(0, 0, 80));
    expect(score).toBeLessThanOrEqual(30);
  });

  it("FNT-0094: zero-coverage input (all fields=0) → score is the defined base value (50)", () => {
    // With all-zero factors and no adjustments, raw stays at the base score of 50.
    const score = computeHealthScore(factors());
    expect(score).toBe(50);
  });

  it("FNT-0095: clamp invariant — result is between 0 and 100 inclusive for extreme inputs", () => {
    const extremes: EcologicalFactors[] = [
      factors(100, 0, 0, 0, 0, 0),          // all live coral  → clamped at 100
      factors(0, 100, 100, 0, 0, 0),         // bleached + dead → clamped at 0
      factors(0, 0, 0, 0, 100, 0),           // 100% crown-of-thorns → very low
    ];
    for (const f of extremes) {
      const score = computeHealthScore(f);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
    }
  });

  it("FNT-0096: mixed factors (live_coral=40, bleached_coral=10, dead_coral=10, algae=10, cot=0, other_organisms=10) → 20 <= score <= 80", () => {
    const score = computeHealthScore(factors(40, 10, 10, 10, 0, 10));
    expect(score).toBeGreaterThanOrEqual(20);
    expect(score).toBeLessThanOrEqual(80);
  });

  it("FNT-0097: applyWeights — computeHealthScore with custom weights returns a numeric result different from default", () => {
    // Source has no standalone applyWeights function; computeHealthScore(factors, weights) is the API
    const f = factors(40, 10, 10, 5, 0, 5);
    const customWeights = {
      live_coral: 0.5,
      bleached_coral: -1.5,
      dead_coral: -1.0,
      algae: -0.2,
      cot: -1.0,
      other_organisms: 0.1,
    };
    const custom = computeHealthScore(f, customWeights);
    const defaultScore = computeHealthScore(f);
    expect(typeof custom).toBe("number");
    expect(custom).not.toBe(defaultScore);
  });

  it("FNT-0098: applyWeights with DEFAULT_WEIGHTS gives same result as computeHealthScore with default weights", () => {
    // Passing DEFAULT_WEIGHTS explicitly must equal calling with no weights argument
    const f = factors(35, 5, 8, 3, 0, 4);
    expect(computeHealthScore(f, DEFAULT_WEIGHTS)).toBe(computeHealthScore(f));
  });

  // ── gradeFromScore (source name) — instructions call it getScoreLabel ──────

  it("FNT-0099: getScoreLabel(85) returns 'good' (source: gradeFromScore — grade labels are 'good'/'moderate'/'poor', not 'Excellent'/'Good'/'Poor')", () => {
    expect(gradeFromScore(85)).toBe("good");
    expect(gradeFromScore(70)).toBe("good");
  });

  it("FNT-0100: getScoreLabel(65) returns 'moderate' (source: gradeFromScore)", () => {
    expect(gradeFromScore(65)).toBe("moderate");
    expect(gradeFromScore(40)).toBe("moderate");
  });

  it("FNT-0101: getScoreLabel(25) returns 'poor' (source: gradeFromScore)", () => {
    expect(gradeFromScore(25)).toBe("poor");
    expect(gradeFromScore(0)).toBe("poor");
  });

  // ── GRADE_COLORS (instructions call it getScoreColor) ────────────────────

  it("FNT-0102: getScoreColor(score) returns a non-empty string for scores 0, 50, 100 (source: GRADE_COLORS keyed by grade)", () => {
    // Source has no getScoreColor(score) function. GRADE_COLORS is a Record<grade, hexColor>.
    // Derive colour by: GRADE_COLORS[gradeFromScore(score)]
    for (const score of [0, 50, 100]) {
      const grade = gradeFromScore(score);
      const colour = GRADE_COLORS[grade];
      expect(typeof colour).toBe("string");
      expect(colour.length).toBeGreaterThan(0);
    }
  });
});

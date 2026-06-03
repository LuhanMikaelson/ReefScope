"""Coral reef health scoring engine.

Maps the 40 Coralscapes segmentation classes into ecological factor groups
and computes a weighted health score on a 0-100 scale.
"""

from __future__ import annotations

from app.models.health import (
    EcologicalFactors,
    HealthAlert,
    ImageHealthScore,
    ProjectHealthSummary,
)

# ── Class-to-factor mapping (verified IDs from coralscapes.py) ──────────

FACTOR_MAPPING: dict[str, set[int]] = {
    "live_coral": {6, 17, 21, 22, 25, 27, 28, 31, 34, 36},
    "bleached_coral": {4, 16, 19, 33},
    "dead_coral": {3, 20, 23, 32, 37},
    "algae": {10},
    "cot": {38},
    "other_organisms": {9, 11, 24, 26, 29, 30, 35, 39},
}

# ── Default weights (positive = healthier, negative = degraded) ─────────

DEFAULT_WEIGHTS: dict[str, float] = {
    "live_coral": 1.0,
    "bleached_coral": -0.8,
    "dead_coral": -0.6,
    "algae": -0.4,
    "cot": -1.0,
    "other_organisms": 0.2,
}

# ── Alert thresholds ────────────────────────────────────────────────────

ALERT_THRESHOLDS = [
    {
        "factor": "bleached_coral",
        "threshold": 10.0,
        "level": "critical",
        "type": "bleaching",
        "template": "Bleaching detected: {value:.1f}% bleached coral coverage",
    },
    {
        "factor": "algae",
        "threshold": 40.0,
        "level": "warning",
        "type": "algae",
        "template": "High algae coverage: {value:.1f}% algae-covered substrate",
    },
    {
        "factor": "cot",
        "threshold": 0.0,
        "level": "critical",
        "type": "cot",
        "template": "Crown of Thorns detected: {value:.1f}% coverage",
    },
]


def extract_ecological_factors(coverage: dict) -> EcologicalFactors:
    """Sum class percentages into ecological factor groups.

    Args:
        coverage: {class_id_str: percentage} from segmentation.
    """
    totals: dict[str, float] = {k: 0.0 for k in FACTOR_MAPPING}

    for class_id_str, pct in coverage.items():
        class_id = int(class_id_str)
        for factor, ids in FACTOR_MAPPING.items():
            if class_id in ids:
                totals[factor] += pct
                break

    return EcologicalFactors(**totals)


def compute_health_score(
    factors: EcologicalFactors,
    weights: dict[str, float] | None = None,
) -> float:
    """Compute health score 0-100.

    Formula: score = clamp(50 + sum(factor_pct * weight * 0.5), 0, 100)
    Base of 50 means a neutral reef (no dominant species) scores 50.
    Live coral pushes up, threats push down.
    """
    w = weights or DEFAULT_WEIGHTS
    raw = 50.0
    raw += factors.live_coral * w.get("live_coral", 1.0) * 0.5
    raw += factors.bleached_coral * w.get("bleached_coral", -0.8) * 0.5
    raw += factors.dead_coral * w.get("dead_coral", -0.6) * 0.5
    raw += factors.algae * w.get("algae", -0.4) * 0.5
    raw += factors.cot * w.get("cot", -1.0) * 0.5
    raw += factors.other_organisms * w.get("other_organisms", 0.2) * 0.5
    return max(0.0, min(100.0, round(raw, 1)))


def grade_from_score(score: float) -> str:
    """Map score to grade: good (>=70), moderate (40-70), poor (<40)."""
    if score >= 70:
        return "good"
    if score >= 40:
        return "moderate"
    return "poor"


def check_alerts(factors: EcologicalFactors) -> list[HealthAlert]:
    """Check ecological factors against alert thresholds."""
    alerts: list[HealthAlert] = []
    for rule in ALERT_THRESHOLDS:
        value = getattr(factors, rule["factor"])
        if value > rule["threshold"]:
            alerts.append(
                HealthAlert(
                    level=rule["level"],
                    type=rule["type"],
                    message=rule["template"].format(value=value),
                    value=round(value, 1),
                )
            )
    return alerts


def assess_image_health(
    image_id: str,
    coverage: dict,
    weights: dict[str, float] | None = None,
) -> ImageHealthScore:
    """Full health assessment for a single image."""
    factors = extract_ecological_factors(coverage)
    score = compute_health_score(factors, weights)
    grade = grade_from_score(score)
    alerts = check_alerts(factors)
    return ImageHealthScore(
        image_id=image_id,
        score=score,
        grade=grade,
        factors=factors,
        alerts=alerts,
    )


def assess_project_health(
    project_id: str,
    image_scores: list[ImageHealthScore],
    total_image_count: int,
    analyzed_count: int,
) -> ProjectHealthSummary:
    """Aggregate image-level health scores into a project summary."""
    if not image_scores:
        return ProjectHealthSummary(
            project_id=project_id,
            mean_score=0.0,
            grade="poor",
            image_count=total_image_count,
            analyzed_count=0,
            factors=EcologicalFactors(),
            alerts=[],
            score_distribution={"good": 0, "moderate": 0, "poor": 0},
            image_scores=[],
        )

    # Aggregate scores
    scores = [s.score for s in image_scores]
    mean_score = round(sum(scores) / len(scores), 1)
    grade = grade_from_score(mean_score)

    # Aggregate factors (mean across images)
    n = len(image_scores)
    agg_factors = EcologicalFactors(
        live_coral=round(sum(s.factors.live_coral for s in image_scores) / n, 2),
        bleached_coral=round(sum(s.factors.bleached_coral for s in image_scores) / n, 2),
        dead_coral=round(sum(s.factors.dead_coral for s in image_scores) / n, 2),
        algae=round(sum(s.factors.algae for s in image_scores) / n, 2),
        cot=round(sum(s.factors.cot for s in image_scores) / n, 2),
        other_organisms=round(sum(s.factors.other_organisms for s in image_scores) / n, 2),
    )

    # Alerts from aggregated factors
    alerts = check_alerts(agg_factors)

    # Score distribution
    dist = {"good": 0, "moderate": 0, "poor": 0}
    for s in image_scores:
        dist[s.grade] += 1

    return ProjectHealthSummary(
        project_id=project_id,
        mean_score=mean_score,
        grade=grade,
        image_count=total_image_count,
        analyzed_count=analyzed_count,
        factors=agg_factors,
        alerts=alerts,
        score_distribution=dist,
        image_scores=image_scores,
    )

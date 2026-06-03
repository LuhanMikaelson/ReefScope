"""Unit tests for health_service — pure functions, no DB, no HTTP."""

import pytest

from app.models.health import EcologicalFactors, ImageHealthScore
from app.services.health_service import (
    DEFAULT_WEIGHTS,
    assess_image_health,
    assess_project_health,
    check_alerts,
    compute_health_score,
    extract_ecological_factors,
    grade_from_score,
)


# ── extract_ecological_factors ──────────────────────────────────────────


class TestExtractEcologicalFactors:
    def test_basic(self):
        """Known class IDs map to correct factor group totals."""
        coverage = {
            "6": 30.0,   # live_coral (other coral alive)
            "22": 10.0,  # live_coral (branching alive)
            "4": 5.0,    # bleached_coral
            "3": 3.0,    # dead_coral
            "10": 8.0,   # algae
            "38": 0.5,   # cot
            "9": 2.0,    # other_organisms (fish)
        }
        factors = extract_ecological_factors(coverage)
        assert factors.live_coral == 40.0
        assert factors.bleached_coral == 5.0
        assert factors.dead_coral == 3.0
        assert factors.algae == 8.0
        assert factors.cot == 0.5
        assert factors.other_organisms == 2.0

    def test_empty(self):
        """Empty coverage → all factors = 0.0."""
        factors = extract_ecological_factors({})
        assert factors.live_coral == 0.0
        assert factors.bleached_coral == 0.0
        assert factors.dead_coral == 0.0
        assert factors.algae == 0.0
        assert factors.cot == 0.0
        assert factors.other_organisms == 0.0

    def test_unmapped_class(self):
        """Unknown class ID is ignored, doesn't crash."""
        coverage = {"6": 20.0, "99": 10.0, "0": 5.0}
        factors = extract_ecological_factors(coverage)
        assert factors.live_coral == 20.0
        # class 99 and class 0 are not in any factor mapping
        assert factors.bleached_coral == 0.0


# ── compute_health_score ────────────────────────────────────────────────


class TestComputeHealthScore:
    def test_default_weights(self):
        """Known factors → expected score with default weights."""
        factors = EcologicalFactors(
            live_coral=40.0, bleached_coral=5.0, dead_coral=3.0,
            algae=2.0, cot=0.0, other_organisms=5.0,
        )
        score = compute_health_score(factors)
        # 50 + 40*1.0*0.5 + 5*(-0.8)*0.5 + 3*(-0.6)*0.5 + 2*(-0.4)*0.5 + 0 + 5*0.2*0.5
        # = 50 + 20 - 2 - 0.9 - 0.4 + 0.5 = 67.2
        assert score == 67.2

    def test_custom_weights(self):
        """Same factors + custom weights → different score."""
        factors = EcologicalFactors(
            live_coral=40.0, bleached_coral=5.0, dead_coral=3.0,
            algae=2.0, cot=0.0, other_organisms=5.0,
        )
        custom = {
            "live_coral": 0.5, "bleached_coral": -1.0, "dead_coral": -0.8,
            "algae": -0.5, "cot": -1.0, "other_organisms": 0.1,
        }
        score_default = compute_health_score(factors)
        score_custom = compute_health_score(factors, custom)
        assert score_custom != score_default

    def test_clamps_to_0_100(self):
        """Extreme factors don't produce score < 0 or > 100."""
        # Very positive
        factors_high = EcologicalFactors(live_coral=100.0)
        assert compute_health_score(factors_high) == 100.0

        # Very negative
        factors_low = EcologicalFactors(bleached_coral=100.0, dead_coral=100.0)
        assert compute_health_score(factors_low) == 0.0

    def test_neutral_reef(self):
        """All factors 0 → score = 50.0 (base score)."""
        factors = EcologicalFactors()
        assert compute_health_score(factors) == 50.0


# ── grade_from_score ────────────────────────────────────────────────────


class TestGradeFromScore:
    def test_good(self):
        assert grade_from_score(85) == "good"

    def test_moderate(self):
        assert grade_from_score(55) == "moderate"

    def test_poor(self):
        assert grade_from_score(25) == "poor"

    def test_boundaries(self):
        assert grade_from_score(70) == "good"
        assert grade_from_score(69.9) == "moderate"
        assert grade_from_score(40) == "moderate"
        assert grade_from_score(39.9) == "poor"


# ── check_alerts ────────────────────────────────────────────────────────


class TestCheckAlerts:
    def test_bleaching(self):
        """bleached_coral=15% → critical bleaching alert."""
        factors = EcologicalFactors(bleached_coral=15.0)
        alerts = check_alerts(factors)
        assert len(alerts) >= 1
        bleach_alerts = [a for a in alerts if a.type == "bleaching"]
        assert len(bleach_alerts) == 1
        assert bleach_alerts[0].level == "critical"

    def test_cot(self):
        """cot=0.5% → critical COT alert (threshold=0)."""
        factors = EcologicalFactors(cot=0.5)
        alerts = check_alerts(factors)
        cot_alerts = [a for a in alerts if a.type == "cot"]
        assert len(cot_alerts) == 1
        assert cot_alerts[0].level == "critical"

    def test_algae(self):
        """algae=45% → warning algae alert."""
        factors = EcologicalFactors(algae=45.0)
        alerts = check_alerts(factors)
        algae_alerts = [a for a in alerts if a.type == "algae"]
        assert len(algae_alerts) == 1
        assert algae_alerts[0].level == "warning"

    def test_none(self):
        """Low values → no alerts."""
        factors = EcologicalFactors(
            live_coral=50.0, bleached_coral=2.0, algae=5.0, cot=0.0,
        )
        alerts = check_alerts(factors)
        assert len(alerts) == 0


# ── assess_image_health (integration of the above) ──────────────────────


class TestAssessImageHealth:
    def test_full_pipeline(self):
        """Full pipeline: coverage → factors → score → grade → alerts."""
        coverage = {
            "6": 30.0,   # live_coral
            "22": 15.0,  # live_coral
            "4": 12.0,   # bleached_coral (triggers alert at >10)
            "10": 5.0,   # algae
            "38": 0.3,   # cot (triggers alert at >0)
        }
        result = assess_image_health("img-1", coverage)
        assert isinstance(result, ImageHealthScore)
        assert result.image_id == "img-1"
        assert 0 <= result.score <= 100
        assert result.grade in ("good", "moderate", "poor")
        assert result.factors.live_coral == 45.0
        assert result.factors.bleached_coral == 12.0
        # Should have bleaching and cot alerts
        alert_types = {a.type for a in result.alerts}
        assert "bleaching" in alert_types
        assert "cot" in alert_types


# ── assess_project_health ───────────────────────────────────────────────


class TestAssessProjectHealth:
    def test_empty(self):
        """No image scores → zero summary."""
        result = assess_project_health("proj-1", [], 5, 0)
        assert result.mean_score == 0.0
        assert result.analyzed_count == 0
        assert result.score_distribution == {"good": 0, "moderate": 0, "poor": 0}

    def test_aggregation(self):
        """Multiple image scores → correct mean, distribution, aggregated factors."""
        score1 = ImageHealthScore(
            image_id="img-1", score=80.0, grade="good",
            factors=EcologicalFactors(live_coral=60.0, bleached_coral=2.0),
            alerts=[],
        )
        score2 = ImageHealthScore(
            image_id="img-2", score=40.0, grade="moderate",
            factors=EcologicalFactors(live_coral=20.0, bleached_coral=15.0),
            alerts=[],
        )
        result = assess_project_health("proj-1", [score1, score2], 5, 2)
        assert result.mean_score == 60.0
        assert result.grade == "moderate"
        assert result.analyzed_count == 2
        assert result.image_count == 5
        assert result.score_distribution["good"] == 1
        assert result.score_distribution["moderate"] == 1
        assert result.factors.live_coral == 40.0  # mean of 60 and 20
        assert result.factors.bleached_coral == 8.5  # mean of 2 and 15

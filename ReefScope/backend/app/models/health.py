from __future__ import annotations

from pydantic import BaseModel


class EcologicalFactors(BaseModel):
    live_coral: float = 0.0
    bleached_coral: float = 0.0
    dead_coral: float = 0.0
    algae: float = 0.0
    cot: float = 0.0
    other_organisms: float = 0.0


class HealthAlert(BaseModel):
    level: str  # 'critical' or 'warning'
    type: str  # 'bleaching', 'algae', 'cot'
    message: str
    value: float


class ImageHealthScore(BaseModel):
    image_id: str
    score: float
    grade: str  # 'good', 'moderate', 'poor'
    factors: EcologicalFactors
    alerts: list[HealthAlert]


class ProjectHealthSummary(BaseModel):
    project_id: str
    mean_score: float
    grade: str
    image_count: int
    analyzed_count: int
    factors: EcologicalFactors
    alerts: list[HealthAlert]
    score_distribution: dict  # {good: n, moderate: n, poor: n}
    image_scores: list[ImageHealthScore]

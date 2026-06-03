from __future__ import annotations

import json
from datetime import datetime

from pydantic import BaseModel, model_validator


class SegmentationResponse(BaseModel):
    id: str
    image_id: str
    user_id: str
    coverage: dict
    class_distribution: list
    inference_mode: str
    processing_time: int
    analyzed_at: datetime

    model_config = {"from_attributes": True}

    @model_validator(mode="before")
    @classmethod
    def parse_json_fields(cls, data: object) -> object:
        if hasattr(data, "__dict__"):
            for field in ("coverage", "class_distribution"):
                val = getattr(data, field, None)
                if isinstance(val, str):
                    try:
                        setattr(data, field, json.loads(val))
                    except (json.JSONDecodeError, TypeError):
                        pass
        return data


class SegmentationDetailResponse(SegmentationResponse):
    """Includes the compressed mask for overlay reconstruction."""
    compressed_mask: str


class AnalyzeRequest(BaseModel):
    image_ids: list[str]
    mode: str = "offline"


class AnalyzeSubmitResponse(BaseModel):
    task_id: str
    status: str
    total_images: int


class BatchTaskStatus(BaseModel):
    task_id: str
    status: str
    progress: float
    completed_count: int
    failed_count: int
    total_count: int
    errors: list[dict]
    results: list[str] | None = None

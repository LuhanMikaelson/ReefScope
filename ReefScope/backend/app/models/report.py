from __future__ import annotations

import json
from datetime import datetime

from pydantic import BaseModel, model_validator


class ReportGenerateRequest(BaseModel):
    report_type: str  # 'subproject', 'project', or 'image'
    image_id: str | None = None  # legacy single-image (on-the-fly)
    image_ids: list[str] | None = None  # persisted image-selection report
    date_range_start: str | None = None
    date_range_end: str | None = None
    included_subproject_ids: list[str] | None = None
    metric_filters: list[str] | None = None
    video_ids: list[str] | None = None


class ReportContentSection(BaseModel):
    title: str
    section_type: str  # executive_summary, methodology, coverage, health, alerts, metadata, images
    data: dict | list | str


class ReportContent(BaseModel):
    report_type: str
    project_name: str
    project_id: str
    generated_at: str
    sections: list[ReportContentSection]
    summary: dict
    filters_applied: dict


class ReportResponse(BaseModel):
    id: str
    project_id: str
    user_id: str
    report_type: str
    content: ReportContent
    format: str
    metadata_json: dict | None = None
    generated_at: datetime

    model_config = {"from_attributes": True}

    @model_validator(mode="before")
    @classmethod
    def parse_json_fields(cls, data: object) -> object:
        if hasattr(data, "__dict__"):
            for field in ("content", "metadata_json"):
                val = getattr(data, field, None)
                if isinstance(val, str):
                    try:
                        setattr(data, field, json.loads(val))
                    except (json.JSONDecodeError, TypeError):
                        pass
        return data


class ReportListItem(BaseModel):
    id: str
    report_type: str
    generated_at: datetime
    filters_summary: str | None = None
    tag: str | None = None

    model_config = {"from_attributes": True}

    @model_validator(mode="before")
    @classmethod
    def extract_filters_summary(cls, data: object) -> object:
        if hasattr(data, "__dict__"):
            meta = getattr(data, "metadata_json", None)
            if isinstance(meta, str):
                try:
                    parsed = json.loads(meta)
                    data.filters_summary = parsed.get("filters_summary")
                    data.tag = parsed.get("tag")
                except (json.JSONDecodeError, TypeError):
                    pass
        return data


class ReportExistingCheck(BaseModel):
    exists: bool
    report_id: str | None = None
    generated_at: datetime | None = None

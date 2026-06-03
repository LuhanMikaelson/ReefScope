from datetime import datetime
from typing import Any

from pydantic import BaseModel


class VideoUploadResponse(BaseModel):
    id: str
    project_id: str
    filename: str
    size: int
    sample_fps: float
    task_id: str | None  # None until analyze is triggered
    status: str
    uploaded_at: datetime


class VideoListItem(BaseModel):
    id: str
    filename: str
    size: int
    sample_fps: float
    original_fps: float | None
    duration_seconds: float | None
    sampled_frame_count: int | None
    status: str
    task_id: str | None
    uploaded_at: datetime
    processed_at: datetime | None


class VideoListResponse(BaseModel):
    videos: list[VideoListItem]
    total: int


class VideoDetailResponse(VideoListItem):
    project_id: str
    aggregate_class_stats: dict[str, Any] | None = None
    output_available: bool


class VideoTaskStatus(BaseModel):
    video_id: str
    status: str
    progress: float
    error: str | None = None

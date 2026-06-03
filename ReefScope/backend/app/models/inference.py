from typing import Dict, Optional

from pydantic import BaseModel


class ClassStat(BaseModel):
    name: str
    pixel_count: int
    percentage: float


class InferenceSubmitResponse(BaseModel):
    task_id: str
    status: str


class InferenceResult(BaseModel):
    overlay_base64: str
    label_map_base64: str
    class_stats: Dict[int, dict]
    image_width: int
    image_height: int


class InferenceTaskStatus(BaseModel):
    task_id: str
    status: str
    progress: float
    error: Optional[str] = None
    result: Optional[dict] = None


class ModelStatusResponse(BaseModel):
    loaded: bool
    model_id: Optional[str]
    device: str
    cache_dir: str

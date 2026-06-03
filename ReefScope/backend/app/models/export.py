from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel


class ExportImageData(BaseModel):
    id: str
    filename: str
    size: int
    dimensions: dict
    metadata_json: dict | None = None
    image_base64: str
    uploaded_at: datetime


class ExportSegmentationData(BaseModel):
    id: str
    image_id: str
    coverage: dict
    class_distribution: list
    inference_mode: str
    processing_time: int
    analyzed_at: datetime


class ExportVideoData(BaseModel):
    id: str
    filename: str
    size: int
    sample_fps: float
    original_fps: float | None = None
    duration_seconds: float | None = None
    total_frames: int | None = None
    sampled_frame_count: int | None = None
    aggregate_class_stats: dict | None = None
    status: str
    uploaded_at: datetime
    processed_at: datetime | None = None
    video_base64: str  # base64-encoded input video bytes
    output_base64: str | None = None  # base64-encoded output (overlay) video, if analysis completed


class ExportReportData(BaseModel):
    id: str
    report_type: str
    content: dict
    format: str
    metadata_json: dict | None = None
    generated_at: datetime


class ExportProjectNode(BaseModel):
    """
    Schema for representing a project and its associated data in an export.

    This model recursively structures a project's hierarchy, including its 
    metadata, environmental parameters, attached images, segmentations, 
    generated reports, and any nested child projects.

    Attributes:
        id (str): The unique identifier of the project.
        name (str): The name of the project.
        parent_id (str | None): The ID of the parent project, if this is a sub-project. Defaults to None.
        location (dict | None): Geographic location data (e.g., latitude, longitude).
        ph (float | None): The pH level of the water at the project site.
        temperature (float | None): The water temperature at the project site.
        date_range (dict | None): The start and end dates for the project's data.
        health_scoring_enabled (bool): Whether health scoring was enabled for this project.
        weights (dict | None): Custom weights used for health score calculations.
        image_count (int): The total number of images associated directly with this project node.
        created_at (datetime): The timestamp when the project was originally created.
        updated_at (datetime): The timestamp when the project was last updated.
        images (list[ExportImageData]): A list of images uploaded to this project node.
        segmentations (list[ExportSegmentationData]): A list of AI segmentations performed on the project's images.
        reports (list[ExportReportData]): A list of generated reports associated with this project.
        children (list[ExportProjectNode]): A recursive list of sub-projects nested under this project.
    """
    id: str
    name: str
    parent_id: str | None = None
    location: dict | None = None
    ph: float | None = None
    temperature: float | None = None
    date_range: dict | None = None
    health_scoring_enabled: bool
    weights: dict | None = None
    image_count: int
    created_at: datetime
    updated_at: datetime
    images: list[ExportImageData]
    segmentations: list[ExportSegmentationData]
    reports: list[ExportReportData]
    videos: list[ExportVideoData]
    children: list[ExportProjectNode]


class ProjectExportResponse(BaseModel):
    """
    Schema for the root of a project export response.

    This model encapsulates all data exported for a specific project,
    including its metadata, sub-projects, images, segmentations, and reports.
    It serves as the top-level container for a complete project snapshot
    in the ReefScope system.

    Attributes:
        version (str): The version of the export schema. Defaults to "1.0".
        app (str): The application generating the export. Defaults to "ReefScope".
        exported_at (str): The timestamp indicating when the export was generated.
        root (ExportProjectNode): The root node of the exported project hierarchy,
            containing all nested projects, images, and related data.
    """
    version: str = "1.0"
    app: str = "ReefScope"
    exported_at: str
    root: ExportProjectNode

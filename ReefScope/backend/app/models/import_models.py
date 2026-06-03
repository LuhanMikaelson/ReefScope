"""Pydantic schemas for project import (inverse of export)."""

from __future__ import annotations

from pydantic import BaseModel, Field

from app.models.export import ExportProjectNode


class ProjectImportRequest(BaseModel):
    """
    Schema for handling the import of a previously exported project.

    This model serves as the payload for reconstructing a project hierarchy from 
    an export file. It largely mirrors the structure of a project export response 
    while optionally allowing the imported project to be nested under an existing 
    parent project in the target system.

    Attributes:
        version (str): The schema version of the import file.
        app (str): The name of the application that generated the export file.
        exported_at (str): The timestamp indicating when the export was originally generated.
        root (ExportProjectNode): The root node of the project hierarchy to be imported, 
            containing all nested sub-projects, images, segmentations, and reports.
        parent_id (str | None): An optional ID of an existing project in the current system 
            where the imported project should be attached as a child. Defaults to None.
    """

    version: str
    app: str
    exported_at: str
    root: ExportProjectNode
    parent_id: str | None = Field(
        None,
        description="Optional: import as child of this existing project",
    )


class ImportedEntityCounts(BaseModel):
    """
    Schema summarizing the total count of entities successfully imported.

    Attributes:
        projects (int): The number of imported project nodes. Defaults to 0.
        images (int): The number of imported image records. Defaults to 0.
        segmentations (int): The number of imported AI segmentation results. Defaults to 0.
        reports (int): The number of imported reports. Defaults to 0.
    """
    projects: int = 0
    images: int = 0
    segmentations: int = 0
    reports: int = 0
    videos: int = 0


class ProjectImportResponse(BaseModel):
    """
    Schema for the response returned after a successful project import.

    Attributes:
        root_project_id (str): The unique identifier of the newly created root project.
        counts (ImportedEntityCounts): A summary object detailing the total entities imported.
    """
    root_project_id: str
    counts: ImportedEntityCounts

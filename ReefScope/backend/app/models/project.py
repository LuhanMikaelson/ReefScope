from __future__ import annotations

import json
from datetime import datetime

from pydantic import BaseModel, Field, model_validator


class ProjectCreate(BaseModel):
    """
    Schema for creating a new project.

    This model defines the required and optional fields when a user 
    creates a new project in the system.

    Attributes:
        name (str): The name of the project. Must be between 1 and 255 characters.
        parent_id (str | None): The ID of the parent project, if this is a sub-project.
        description (str | None): A detailed description of the project.
        location (dict | None): Geographic location data (e.g., latitude, longitude).
        ph (float | None): The pH level of the water. Must be between 0 and 14.
        temperature (float | None): The water temperature.
        date_range (dict | None): The start and end dates for the project data.
        health_scoring_enabled (bool): Whether health scoring is enabled for this project.
        weights (dict | None): Custom weights for health score calculation.
    """
    name: str = Field(..., min_length=1, max_length=255)
    parent_id: str | None = None
    description: str | None = None
    location: dict | None = None
    ph: float | None = Field(None, ge=0, le=14)
    temperature: float | None = None
    date_range: dict | None = None
    health_scoring_enabled: bool = False
    weights: dict | None = None


class ProjectUpdate(BaseModel):
    """
    Schema for updating an existing project.

    All fields are optional, allowing partial updates. Only the provided 
    fields will be modified in the database.

    Attributes:
        name (str | None): The new name of the project. Must be between 1 and 255 characters.
        description (str | None): The new description of the project.
        location (dict | None): The updated geographic location data.
        ph (float | None): The updated pH level. Must be between 0 and 14.
        temperature (float | None): The updated water temperature.
        date_range (dict | None): The updated start and end dates.
        health_scoring_enabled (bool | None): The updated health scoring flag.
        weights (dict | None): The updated custom weights for health score calculation.
    """
    name: str | None = Field(None, min_length=1, max_length=255)
    description: str | None = None
    location: dict | None = None
    ph: float | None = Field(None, ge=0, le=14)
    temperature: float | None = None
    date_range: dict | None = None
    health_scoring_enabled: bool | None = None
    weights: dict | None = None


class ProjectResponse(BaseModel):
    """
    Schema for representing a project in API responses.

    Includes all project attributes as well as aggregated metadata such as
    image counts and child project counts. It supports loading data directly
    from SQLAlchemy ORM objects.

    Attributes:
        id (str): The unique identifier of the project.
        user_id (str): The ID of the user who owns the project.
        parent_id (str | None): The ID of the parent project, if applicable.
        name (str): The name of the project.
        description (str | None): The project description.
        location (dict | None): The geographic location data.
        ph (float | None): The pH level of the water.
        temperature (float | None): The water temperature.
        date_range (dict | None): The start and end dates of the project data.
        health_scoring_enabled (bool): Whether health scoring is enabled.
        weights (dict | None): Custom weights for health score calculation.
        image_count (int): The total number of images associated with the project.
        children_count (int): The number of immediate sub-projects. Defaults to 0.
        cover_thumbnail (str | None): URL or path to the cover thumbnail image.
        created_at (datetime): The timestamp when the project was created.
        updated_at (datetime): The timestamp when the project was last updated.
    """
    id: str
    user_id: str
    parent_id: str | None
    name: str
    description: str | None = None
    location: dict | None = None
    ph: float | None = None
    temperature: float | None = None
    date_range: dict | None = None
    health_scoring_enabled: bool
    weights: dict | None = None
    image_count: int
    analyzed_count: int = 0
    video_count: int = 0
    analyzed_video_count: int = 0
    children_count: int = 0
    cover_thumbnail: str | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}

    @model_validator(mode="before")
    @classmethod
    def parse_json_fields(cls, data: object) -> object:
        """
        Parse JSON text columns from ORM objects into dicts.

        Builds a plain dict from the ORM model's attributes instead of
        mutating in-place, which would cause SQLAlchemy autoflush errors
        when it tries to write a Python dict back to a TEXT column.

        Args:
            data (object): The input data, typically an SQLAlchemy ORM instance.

        Returns:
            object: A dictionary with parsed JSON fields if the input was an ORM object,
                    otherwise returns the input data unchanged.
        """
        if hasattr(data, "__dict__") and not isinstance(data, dict):
            # Copy ORM attributes, excluding SQLAlchemy internal state
            result = {k: v for k, v in vars(data).items() if not k.startswith("_")}
            for field in ("location", "date_range", "weights"):
                val = result.get(field)
                if isinstance(val, str):
                    try:
                        result[field] = json.loads(val)
                    except (json.JSONDecodeError, TypeError):
                        pass
            return result
        return data


class ProjectListResponse(BaseModel):
    """
    Schema for paginated lists of projects in API responses.

    Attributes:
        projects (list[ProjectResponse]): A list of project response objects.
        total (int): The total count of projects matching the query parameters.
    """
    projects: list[ProjectResponse]
    total: int


class ProjectAncestor(BaseModel):
    """
    Schema representing a minimal project structure for breadcrumbs or ancestor paths.

    Attributes:
        id (str): The unique identifier of the ancestor project.
        name (str): The name of the ancestor project.
        parent_id (str | None): The ID of the ancestor's parent project.
    """
    id: str
    name: str
    parent_id: str | None


class DeleteSummary(BaseModel):
    """
    Schema summarizing the results of a project deletion operation.

    Attributes:
        deleted_projects (int): The number of projects successfully deleted.
        deleted_images (int): The number of associated images successfully deleted.
    """
    deleted_projects: int
    deleted_images: int


class InheritedMetadata(BaseModel):
    """
    Schema representing metadata that can be inherited from a parent project.

    Attributes:
        location (dict | None): Inherited geographic location data.
        ph (float | None): Inherited pH level.
        temperature (float | None): Inherited water temperature.
        date_range (dict | None): Inherited start and end dates.
    """
    location: dict | None = None
    ph: float | None = None
    temperature: float | None = None
    date_range: dict | None = None


class ApplyMetadataRequest(BaseModel):
    """
    Schema for a request to apply parent project metadata to its children.

    Attributes:
        apply_ph (bool): Whether to apply the parent's pH value to children.
        apply_temperature (bool): Whether to apply the parent's temperature value to children.
        include_children (bool): Whether to recursively apply metadata to all descendants.
    """
    apply_ph: bool = False
    apply_temperature: bool = False
    include_children: bool = False


class ApplyMetadataResponse(BaseModel):
    """
    Schema summarizing the results of applying metadata.

    Attributes:
        updated_count (int): The number of child projects that were updated.
    """
    updated_count: int

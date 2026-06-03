from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel


class ImageUploadResponse(BaseModel):
    """
    Response schema for a successful image upload operation.

    Attributes:
        id (str): Unique identifier for the uploaded image.
        project_id (str): Identifier of the project this image belongs to.
        filename (str): Original filename of the uploaded image.
        size (int): Size of the image file in bytes.
        dimensions (dict): Dictionary containing 'width' and 'height' of the image.
        uploaded_at (datetime): Timestamp when the image was uploaded.
    """
    id: str
    project_id: str
    filename: str
    size: int
    dimensions: dict
    uploaded_at: datetime

    model_config = {"from_attributes": True}


class ImageListItem(BaseModel):
    """
    Schema representing a summarized image view for listing purposes.

    Provides essential details and a lightweight thumbnail for displaying
    images in a gallery or list view.

    Attributes:
        id (str): Unique identifier for the image.
        filename (str): Original filename of the image.
        size (int): Size of the image file in bytes.
        dimensions (dict): Dictionary containing 'width' and 'height' of the image.
        thumbnail_base64 (str): Base64-encoded string of the image thumbnail.
        ph (float | None): pH value associated with the image environment, if any.
        temperature (float | None): Temperature value associated with the image environment, if any.
        uploaded_at (datetime): Timestamp when the image was uploaded.
    """
    id: str
    filename: str
    size: int
    dimensions: dict
    thumbnail_base64: str
    ph: float | None = None
    temperature: float | None = None
    uploaded_at: datetime


class ImageListResponse(BaseModel):
    """
    Response schema for paginated image lists.

    Attributes:
        images (list[ImageListItem]): A list of image summaries.
        total (int): Total number of images matching the query criteria.
    """
    images: list[ImageListItem]
    total: int


class ImageDetailResponse(BaseModel):
    """
    Response schema containing full details of a specific image.

    Includes comprehensive metadata and the full-resolution image
    encoded as a base64 string.

    Attributes:
        id (str): Unique identifier for the image.
        project_id (str): Identifier of the associated project.
        filename (str): Original filename of the image.
        size (int): Size of the image file in bytes.
        dimensions (dict): Dictionary containing 'width' and 'height' of the image.
        metadata_json (dict | None): Arbitrary JSON metadata associated with the image.
        image_base64 (str): Base64-encoded string of the full-resolution image.
        ph (float | None): pH value associated with the image environment.
        temperature (float | None): Temperature value associated with the image environment.
        uploaded_at (datetime): Timestamp when the image was uploaded.
    """
    id: str
    project_id: str
    filename: str
    size: int
    dimensions: dict
    metadata_json: dict | None = None
    image_base64: str
    ph: float | None = None
    temperature: float | None = None
    uploaded_at: datetime


class ImageMetadataUpdate(BaseModel):
    """
    Request schema for updating an image's metadata.

    Allows partial updates to the image's environmental and custom metadata.

    Attributes:
        metadata_json (dict | None): Updated arbitrary JSON metadata.
        ph (float | None): Updated pH value.
        temperature (float | None): Updated temperature value.
    """
    metadata_json: dict | None = None
    ph: float | None = None
    temperature: float | None = None

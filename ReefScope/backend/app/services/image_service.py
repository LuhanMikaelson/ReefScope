from __future__ import annotations

import io
import json
import logging

from PIL import Image
from PIL.ExifTags import TAGS, GPSTAGS
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Project, ProjectImage

logger = logging.getLogger(__name__)

ALLOWED_TYPES = {"image/jpeg", "image/png"}
ALLOWED_FORMATS = {"JPEG", "PNG"}
MAX_SIZE_BYTES = 50 * 1024 * 1024  # 50 MB


async def upload_image(
    db: AsyncSession,
    user_id: str,
    project_id: str,
    filename: str,
    content_type: str,
    contents: bytes,
) -> ProjectImage:
    """
    Validate, generate a thumbnail, and store an uploaded image in the database.

    This function performs security checks on the file size and format, 
    extracts image dimensions and EXIF metadata, generates a JPEG thumbnail, 
    and saves the image record to the database.

    Args:
        db (AsyncSession): The asynchronous database session.
        user_id (str): The ID of the user uploading the image.
        project_id (str): The ID of the project to which the image belongs.
        filename (str): The original filename of the uploaded image.
        content_type (str): The MIME type of the uploaded file.
        contents (bytes): The raw byte content of the image file.

    Returns:
        ProjectImage: The newly created image database record.

    Raises:
        ValueError: If the specified content type is unsupported, file size exceeds the limit,
            the image format is invalid, or the specified project is not found.
    """
    if content_type not in ALLOWED_TYPES:
        raise ValueError("Only JPEG and PNG images are supported")

    if len(contents) > MAX_SIZE_BYTES:
        raise ValueError("Image exceeds 50MB limit")

    # Verify project exists and is owned by user
    stmt = select(Project).where(
        Project.id == project_id, Project.user_id == user_id
    )
    result = await db.execute(stmt)
    project = result.scalar_one_or_none()
    if not project:
        raise ValueError("Project not found")

    # Verify and open the image from bytes
    try:
        img = Image.open(io.BytesIO(contents))
        img.verify()  # Verifies that it is, in fact, a valid image
        
        # PIL's verify() requires reopening the image to manipulate it
        img = Image.open(io.BytesIO(contents))
    except Exception as e:
        logger.error("Failed to parse image contents: %s", e)
        raise ValueError("Invalid image file format")

    if img.format not in ALLOWED_FORMATS:
        raise ValueError("Only JPEG and PNG images are supported.")
    
    width, height = img.size

    # Generate thumbnail
    thumbnail_bytes = generate_thumbnail(contents)

    # Extract EXIF
    exif_data = extract_exif(contents)

    image = ProjectImage(
        project_id=project_id,
        user_id=user_id,
        filename=filename,
        blob=contents,
        thumbnail=thumbnail_bytes,
        size=len(contents),
        dimensions=json.dumps({"width": width, "height": height}),
        metadata_json=json.dumps(exif_data) if exif_data else None,
    )
    db.add(image)

    # Increment project image count
    project.image_count = project.image_count + 1

    await db.commit()
    await db.refresh(image)
    logger.info("Uploaded image %s to project %s", image.id, project_id)
    return image


async def list_images(
    db: AsyncSession, project_id: str, user_id: str
) -> list[ProjectImage]:
    """
    Retrieve a list of all images associated with a specific project.

    Args:
        db (AsyncSession): The asynchronous database session.
        project_id (str): The ID of the target project.
        user_id (str): The ID of the user requesting the images.

    Returns:
        list[ProjectImage]: A list of image records ordered by upload date descending.
    """
    stmt = (
        select(ProjectImage)
        .where(
            ProjectImage.project_id == project_id,
            ProjectImage.user_id == user_id,
        )
        .order_by(ProjectImage.uploaded_at.desc())
    )
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def get_image(
    db: AsyncSession, image_id: str, user_id: str
) -> ProjectImage:
    """
    Retrieve a single image record by its ID, ensuring the user owns it.

    Args:
        db (AsyncSession): The asynchronous database session.
        image_id (str): The ID of the image to retrieve.
        user_id (str): The ID of the user requesting the image.

    Returns:
        ProjectImage: The requested image database record.

    Raises:
        ValueError: If the image does not exist or does not belong to the user.
    """
    stmt = select(ProjectImage).where(
        ProjectImage.id == image_id,
        ProjectImage.user_id == user_id,
    )
    result = await db.execute(stmt)
    image = result.scalar_one_or_none()
    if not image:
        raise ValueError("Image not found")
    return image


async def update_image_metadata(
    db: AsyncSession,
    image_id: str,
    user_id: str,
    metadata: dict | None,
    ph: float | None = None,
    temperature: float | None = None,
) -> ProjectImage:
    """
    Update the metadata, pH, and/or temperature values for a specific image.

    Args:
        db (AsyncSession): The asynchronous database session.
        image_id (str): The ID of the image to update.
        user_id (str): The ID of the user who owns the image.
        metadata (dict | None): A dictionary of metadata to store as JSON, or None.
        ph (float | None, optional): The pH value associated with the image. Defaults to None.
        temperature (float | None, optional): The temperature value. Defaults to None.

    Returns:
        ProjectImage: The updated image database record.
    """
    image = await get_image(db, image_id, user_id)
    image.metadata_json = json.dumps(metadata) if metadata else None
    image.ph = ph
    image.temperature = temperature
    await db.commit()
    await db.refresh(image)
    return image


async def delete_image(
    db: AsyncSession, image_id: str, user_id: str
) -> None:
    """
    Delete an image from the database and decrement the associated project's image count.

    Args:
        db (AsyncSession): The asynchronous database session.
        image_id (str): The ID of the image to delete.
        user_id (str): The ID of the user requesting the deletion.

    Raises:
        ValueError: If the image does not exist or does not belong to the user.
    """
    image = await get_image(db, image_id, user_id)

    # Decrement project image count
    stmt = select(Project).where(Project.id == image.project_id)
    result = await db.execute(stmt)
    project = result.scalar_one_or_none()
    if project:
        project.image_count = max(0, project.image_count - 1)

    await db.delete(image)
    await db.commit()
    logger.info("Deleted image %s", image_id)


def generate_thumbnail(image_bytes: bytes, max_size: int = 200) -> bytes:
    """
    Resize image to fit within max_size x max_size and return JPEG bytes.

    Args:
        image_bytes (bytes): The raw byte content of the original image.
        max_size (int, optional): The maximum width and height for the thumbnail. Defaults to 200.

    Returns:
        bytes: The raw byte content of the generated JPEG thumbnail.
    """
    img = Image.open(io.BytesIO(image_bytes))
    img.thumbnail((max_size, max_size), Image.LANCZOS)
    if img.mode != "RGB":
        img = img.convert("RGB")
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=80)
    return buf.getvalue()


def extract_exif(image_bytes: bytes) -> dict | None:
    """
    Extract useful EXIF metadata and GPS coordinates from image bytes.

    Args:
        image_bytes (bytes): The raw byte content of the image to extract EXIF data from.

    Returns:
        dict | None: A dictionary containing parsed EXIF tags and GPS data,
            or None if no EXIF data is found or an error occurs during parsing.
    """
    try:
        img = Image.open(io.BytesIO(image_bytes))
        exif_data = img.getexif()
        if not exif_data:
            return None

        parsed: dict = {}
        for tag_id, value in exif_data.items():
            tag = TAGS.get(tag_id, tag_id)
            if isinstance(tag, str) and tag in (
                "Make", "Model", "DateTime", "DateTimeOriginal",
                "ExposureTime", "FNumber", "ISOSpeedRatings",
                "FocalLength", "ImageWidth", "ImageLength",
            ):
                parsed[tag] = str(value)

        # Extract GPS info
        gps_info = exif_data.get_ifd(0x8825)
        if gps_info:
            gps = {}
            for key, val in gps_info.items():
                decode = GPSTAGS.get(key, key)
                gps[decode] = val

            lat = _convert_gps_to_decimal(
                gps.get("GPSLatitude"), gps.get("GPSLatitudeRef")
            )
            lng = _convert_gps_to_decimal(
                gps.get("GPSLongitude"), gps.get("GPSLongitudeRef")
            )
            if lat is not None and lng is not None:
                parsed["gps"] = {"latitude": lat, "longitude": lng}

        return parsed if parsed else None
    except Exception:
        return None


def _convert_gps_to_decimal(
    coords: tuple | None, ref: str | None
) -> float | None:
    """
    Convert GPS coordinates from Degrees, Minutes, Seconds (DMS) to decimal degrees.

    Args:
        coords (tuple | None): A tuple containing degrees, minutes, and seconds.
        ref (str | None): The reference hemisphere (e.g., 'N', 'S', 'E', 'W').

    Returns:
        float | None: The decimal degree representation, or None if invalid input.
    """
    if not coords or not ref:
        return None
    try:
        degrees = float(coords[0])
        minutes = float(coords[1])
        seconds = float(coords[2])
        decimal = degrees + minutes / 60 + seconds / 3600
        if ref in ("S", "W"):
            decimal = -decimal
        return round(decimal, 6)
    except (IndexError, TypeError, ValueError):
        return None

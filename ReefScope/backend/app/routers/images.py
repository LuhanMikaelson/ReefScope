import base64
import json
import logging
from typing import List

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.models import User
from app.dependencies import get_current_user
from app.models.image import (
    ImageDetailResponse,
    ImageListItem,
    ImageListResponse,
    ImageMetadataUpdate,
    ImageUploadResponse,
)
from app.services import image_service

logger = logging.getLogger(__name__)
router = APIRouter(tags=["images"])


@router.post(
    "/projects/{project_id}/images",
    response_model=list[ImageUploadResponse],
    status_code=201,
)
async def upload_images(
    project_id: str,
    files: List[UploadFile] = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Upload one or more images to a project."""
    results = []
    errors = []

    for f in files:
        try:
            contents = await f.read()
            image = await image_service.upload_image(
                db,
                current_user.id,
                project_id,
                filename=f.filename or "unnamed",
                content_type=f.content_type or "",
                contents=contents,
            )
            resp = ImageUploadResponse(
                id=image.id,
                project_id=image.project_id,
                filename=image.filename,
                size=image.size,
                dimensions=json.loads(image.dimensions),
                uploaded_at=image.uploaded_at,
            )
            results.append(resp)
        except ValueError as e:
            errors.append({"filename": f.filename, "error": str(e)})
        except Exception as e:
            logger.exception("Failed to upload %s", f.filename)
            errors.append({"filename": f.filename, "error": "Upload failed"})

    if not results and errors:
        raise HTTPException(
            status_code=400,
            detail={"message": "All uploads failed", "errors": errors},
        )

    return results


@router.get(
    "/projects/{project_id}/images",
    response_model=ImageListResponse,
)
async def list_images(
    project_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List images for a project with base64 thumbnails."""
    images = await image_service.list_images(db, project_id, current_user.id)
    items = []
    for img in images:
        items.append(
            ImageListItem(
                id=img.id,
                filename=img.filename,
                size=img.size,
                dimensions=json.loads(img.dimensions),
                thumbnail_base64=base64.b64encode(img.thumbnail).decode("utf-8"),
                ph=img.ph,
                temperature=img.temperature,
                uploaded_at=img.uploaded_at,
            )
        )
    return ImageListResponse(images=items, total=len(items))


@router.get("/images/{image_id}", response_model=ImageDetailResponse)
async def get_image(
    image_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get full image detail with base64-encoded image data."""
    try:
        image = await image_service.get_image(db, image_id, current_user.id)
        meta = None
        if image.metadata_json:
            try:
                meta = json.loads(image.metadata_json)
            except (json.JSONDecodeError, TypeError):
                pass

        return ImageDetailResponse(
            id=image.id,
            project_id=image.project_id,
            filename=image.filename,
            size=image.size,
            dimensions=json.loads(image.dimensions),
            metadata_json=meta,
            ph=image.ph,
            temperature=image.temperature,
            image_base64=base64.b64encode(image.blob).decode("utf-8"),
            uploaded_at=image.uploaded_at,
        )
    except ValueError:
        raise HTTPException(status_code=404, detail="Image not found")


@router.put("/images/{image_id}", response_model=ImageDetailResponse)
async def update_image_metadata(
    image_id: str,
    body: ImageMetadataUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update image metadata."""
    try:
        image = await image_service.update_image_metadata(
            db, image_id, current_user.id, body.metadata_json,
            ph=body.ph, temperature=body.temperature,
        )
        meta = None
        if image.metadata_json:
            try:
                meta = json.loads(image.metadata_json)
            except (json.JSONDecodeError, TypeError):
                pass

        return ImageDetailResponse(
            id=image.id,
            project_id=image.project_id,
            filename=image.filename,
            size=image.size,
            dimensions=json.loads(image.dimensions),
            metadata_json=meta,
            ph=image.ph,
            temperature=image.temperature,
            image_base64=base64.b64encode(image.blob).decode("utf-8"),
            uploaded_at=image.uploaded_at,
        )
    except ValueError:
        raise HTTPException(status_code=404, detail="Image not found")


@router.delete("/images/{image_id}", status_code=204)
async def delete_image(
    image_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete an image."""
    try:
        await image_service.delete_image(db, image_id, current_user.id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Image not found")

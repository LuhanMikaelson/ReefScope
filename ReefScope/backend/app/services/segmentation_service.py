from __future__ import annotations

import json
import logging
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import ProjectImage, Segmentation

logger = logging.getLogger(__name__)


async def create_segmentation(
    db: AsyncSession,
    image_id: str,
    user_id: str,
    label_map_b64: str,
    class_stats: dict,
    inference_mode: str,
    processing_time_ms: int,
) -> Segmentation:
    """Create or replace a segmentation for an image."""
    # Build coverage: {class_id_str: percentage}
    coverage = {str(k): v["percentage"] for k, v in class_stats.items()}

    # Build class_distribution: sorted by percentage desc
    class_distribution = sorted(
        [
            {
                "class_id": int(k),
                "name": v["name"],
                "percentage": v["percentage"],
            }
            for k, v in class_stats.items()
        ],
        key=lambda x: x["percentage"],
        reverse=True,
    )

    # Check for existing (replace on re-analysis)
    existing = await get_segmentation_by_image(db, image_id)
    if existing:
        existing.compressed_mask = label_map_b64
        existing.coverage = json.dumps(coverage)
        existing.class_distribution = json.dumps(class_distribution)
        existing.inference_mode = inference_mode
        existing.processing_time = processing_time_ms
        existing.analyzed_at = datetime.utcnow()
        await db.commit()
        await db.refresh(existing)
        logger.info("Updated segmentation for image %s", image_id)
        return existing

    seg = Segmentation(
        image_id=image_id,
        user_id=user_id,
        compressed_mask=label_map_b64,
        coverage=json.dumps(coverage),
        class_distribution=json.dumps(class_distribution),
        inference_mode=inference_mode,
        processing_time=processing_time_ms,
    )
    db.add(seg)
    await db.commit()
    await db.refresh(seg)
    logger.info("Created segmentation %s for image %s", seg.id, image_id)
    return seg


async def get_segmentation_by_image(
    db: AsyncSession, image_id: str
) -> Segmentation | None:
    """Get segmentation for a specific image."""
    stmt = select(Segmentation).where(Segmentation.image_id == image_id)
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def get_segmentations_by_project(
    db: AsyncSession, project_id: str, user_id: str
) -> list[Segmentation]:
    """Get all segmentations for images in a project."""
    stmt = (
        select(Segmentation)
        .join(ProjectImage, Segmentation.image_id == ProjectImage.id)
        .where(
            ProjectImage.project_id == project_id,
            Segmentation.user_id == user_id,
        )
        .order_by(Segmentation.analyzed_at.desc())
    )
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def delete_segmentation(
    db: AsyncSession, segmentation_id: str
) -> None:
    """Delete a segmentation by ID."""
    stmt = select(Segmentation).where(Segmentation.id == segmentation_id)
    result = await db.execute(stmt)
    seg = result.scalar_one_or_none()
    if seg:
        await db.delete(seg)
        await db.commit()
        logger.info("Deleted segmentation %s", segmentation_id)

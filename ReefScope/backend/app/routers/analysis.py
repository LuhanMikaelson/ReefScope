import asyncio
import base64
import io
import json
import logging
import time

import numpy as np
from fastapi import APIRouter, Depends, HTTPException, Request
from PIL import Image
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.models import ProjectImage, User
from app.dependencies import get_current_user
from app.core.coralscapes import get_color_map_array
from app.models.health import ImageHealthScore, ProjectHealthSummary
from app.models.segmentation import (
    AnalyzeRequest,
    AnalyzeSubmitResponse,
    BatchTaskStatus,
    SegmentationDetailResponse,
    SegmentationResponse,
)
from app.services import health_service, notification_service, segmentation_service
from app.services.inference_engine import InferenceEngine
from app.services.task_manager import TaskManager, TaskStatus

logger = logging.getLogger(__name__)
router = APIRouter(tags=["analysis"])

# Shared task manager for analysis tasks
_task_manager = TaskManager()
_cancelled: set[str] = set()


@router.post(
    "/projects/{project_id}/analyze",
    response_model=AnalyzeSubmitResponse,
)
async def analyze_images(
    project_id: str,
    body: AnalyzeRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Submit images for segmentation analysis. Returns a task_id for polling."""
    if not body.image_ids:
        raise HTTPException(400, "No image IDs provided")

    task_id = await _task_manager.create_task()

    asyncio.create_task(
        _run_batch_analysis(
            request.app,
            task_id,
            project_id,
            body.image_ids,
            body.mode,
            current_user.id,
        )
    )

    return AnalyzeSubmitResponse(
        task_id=task_id,
        status="pending",
        total_images=len(body.image_ids),
    )


@router.get(
    "/projects/{project_id}/analyze/task/{task_id}",
    response_model=BatchTaskStatus,
)
async def get_analysis_task_status(
    project_id: str,
    task_id: str,
    current_user: User = Depends(get_current_user),
):
    """Poll for batch analysis task progress."""
    task = await _task_manager.get_task(task_id)
    if task is None:
        raise HTTPException(404, "Task not found")

    result = task.result or {}
    return BatchTaskStatus(
        task_id=task.id,
        status=task.status.value,
        progress=task.progress,
        completed_count=result.get("completed_count", 0),
        failed_count=result.get("failed_count", 0),
        total_count=result.get("total_count", 0),
        errors=result.get("errors", []),
        results=result.get("segmentation_ids") if task.status == TaskStatus.COMPLETED else None,
    )


@router.post("/projects/{project_id}/analyze/cancel/{task_id}")
async def cancel_analysis(
    project_id: str,
    task_id: str,
    current_user: User = Depends(get_current_user),
):
    """Cancel a running batch analysis."""
    _cancelled.add(task_id)
    return {"status": "cancellation_requested"}


@router.get(
    "/projects/{project_id}/segmentations",
    response_model=list[SegmentationResponse],
)
async def list_project_segmentations(
    project_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all segmentations for images in a project."""
    segs = await segmentation_service.get_segmentations_by_project(
        db, project_id, current_user.id
    )
    return [SegmentationResponse.model_validate(s) for s in segs]


@router.get(
    "/segmentations/{image_id}",
    response_model=SegmentationDetailResponse,
)
async def get_image_segmentation(
    image_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get full segmentation detail for an image including the mask."""
    seg = await segmentation_service.get_segmentation_by_image(db, image_id)
    if not seg or seg.user_id != current_user.id:
        raise HTTPException(404, "Segmentation not found")
    return SegmentationDetailResponse.model_validate(seg)


@router.get("/segmentations/{image_id}/overlay")
async def get_segmentation_overlay(
    image_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Reconstruct and return the color overlay as base64 PNG from the stored mask."""
    seg = await segmentation_service.get_segmentation_by_image(db, image_id)
    if not seg or seg.user_id != current_user.id:
        raise HTTPException(404, "Segmentation not found")

    try:
        label_bytes = base64.b64decode(seg.compressed_mask)
        label_map = np.load(io.BytesIO(label_bytes))
        color_map = get_color_map_array()
        overlay = color_map[label_map]

        overlay_img = Image.fromarray(overlay.astype(np.uint8))
        buf = io.BytesIO()
        overlay_img.save(buf, format="PNG")
        overlay_b64 = base64.b64encode(buf.getvalue()).decode("utf-8")

        return {"overlay_base64": overlay_b64}
    except Exception as e:
        logger.exception("Failed to reconstruct overlay for image %s", image_id)
        raise HTTPException(500, f"Failed to reconstruct overlay: {e}")


@router.get(
    "/projects/{project_id}/health",
    response_model=ProjectHealthSummary,
)
async def get_project_health(
    project_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get aggregated health summary for a project."""
    from app.services import project_service

    try:
        project = await project_service.get_project(db, current_user.id, project_id)
    except ValueError:
        raise HTTPException(404, "Project not found")

    # Get project weights if configured
    weights = None
    if project.weights:
        try:
            weights = json.loads(project.weights)
        except (json.JSONDecodeError, TypeError):
            pass

    segs = await segmentation_service.get_segmentations_by_project(
        db, project_id, current_user.id
    )

    image_scores: list[ImageHealthScore] = []
    for seg in segs:
        try:
            coverage = json.loads(seg.coverage)
        except (json.JSONDecodeError, TypeError):
            continue
        score = health_service.assess_image_health(seg.image_id, coverage, weights)
        image_scores.append(score)

    return health_service.assess_project_health(
        project_id, image_scores, project.image_count, len(segs)
    )


@router.get(
    "/projects/{project_id}/health/{image_id}",
    response_model=ImageHealthScore,
)
async def get_image_health(
    project_id: str,
    image_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get health score for a single image."""
    from app.services import project_service

    try:
        project = await project_service.get_project(db, current_user.id, project_id)
    except ValueError:
        raise HTTPException(404, "Project not found")

    seg = await segmentation_service.get_segmentation_by_image(db, image_id)
    if not seg or seg.user_id != current_user.id:
        raise HTTPException(404, "Segmentation not found for this image")

    weights = None
    if project.weights:
        try:
            weights = json.loads(project.weights)
        except (json.JSONDecodeError, TypeError):
            pass

    coverage = json.loads(seg.coverage)
    return health_service.assess_image_health(image_id, coverage, weights)


# ── Background batch analysis ───────────────────────────────────────────

async def _run_batch_analysis(
    app,
    task_id: str,
    project_id: str,
    image_ids: list[str],
    mode: str,
    user_id: str,
):
    """Background coroutine: process images sequentially, persist results."""
    from app.db.database import AsyncSessionLocal

    mm = app.state.model_manager
    from app.services import settings_service
    async with AsyncSessionLocal() as token_db:
        hf_token = await settings_service.get_decrypted_hf_token(token_db, user_id)

    if mode == "online":
        from app.services.online_inference import OnlineInferenceClient
        online_client = OnlineInferenceClient(api_token=hf_token)
        engine = None
    else:
        online_client = None
        mm.load_model(token=hf_token)
        engine = InferenceEngine(mm)
    total = len(image_ids)
    completed = 0
    failed = 0
    errors: list[dict] = []
    seg_ids: list[str] = []

    # Update task with initial metadata
    await _task_manager.update_progress(task_id, 0.0)
    task = await _task_manager.get_task(task_id)
    if task:
        task.result = {
            "completed_count": 0,
            "failed_count": 0,
            "total_count": total,
            "errors": [],
        }

    try:
        for i, image_id in enumerate(image_ids):
            # Check cancellation
            if task_id in _cancelled:
                _cancelled.discard(task_id)
                task = await _task_manager.get_task(task_id)
                if task:
                    task.result = {
                        "completed_count": completed,
                        "failed_count": failed,
                        "total_count": total,
                        "errors": errors,
                    }
                await _task_manager.fail_task(task_id, "Cancelled by user")
                return

            try:
                async with AsyncSessionLocal() as db:
                    # Load image from DB
                    from sqlalchemy import select
                    stmt = select(ProjectImage).where(
                        ProjectImage.id == image_id,
                        ProjectImage.user_id == user_id,
                    )
                    result = await db.execute(stmt)
                    img_record = result.scalar_one_or_none()
                    if not img_record:
                        raise ValueError(f"Image {image_id} not found")

                    # Run segmentation
                    pil_image = Image.open(io.BytesIO(img_record.blob)).convert("RGB")
                    start_time = time.time()
                    loop = asyncio.get_event_loop()
                    if mode == "online":
                        label_map, color_overlay, class_stats = await online_client.segment_image(pil_image)
                    else:
                        label_map, color_overlay, class_stats = await loop.run_in_executor(
                            None,
                            lambda: engine.segment_image(pil_image),
                        )
                    processing_time_ms = int((time.time() - start_time) * 1000)

                    # Encode label map as base64 numpy
                    label_buf = io.BytesIO()
                    np.save(label_buf, label_map)
                    label_b64 = base64.b64encode(label_buf.getvalue()).decode("utf-8")

                    # Persist segmentation
                    seg = await segmentation_service.create_segmentation(
                        db,
                        image_id=image_id,
                        user_id=user_id,
                        label_map_b64=label_b64,
                        class_stats=class_stats,
                        inference_mode=mode,
                        processing_time_ms=processing_time_ms,
                    )
                    seg_ids.append(seg.id)
                    completed += 1

                    # Compute alerts and persist as notifications (replaces any
                    # previous notifications for this image so re-analysis is clean)
                    try:
                        from app.services import project_service
                        project = await project_service.get_project(db, user_id, project_id)
                        coverage = json.loads(seg.coverage)
                        health = health_service.assess_image_health(image_id, coverage)
                        await notification_service.replace_image_notifications(
                            db, user_id, project_id, project.name, image_id, health.alerts
                        )
                        if health.alerts:
                            logger.info(
                                "Replaced notifications for image %s: %d alert(s)",
                                image_id, len(health.alerts),
                            )
                    except Exception:
                        logger.exception("Failed to persist notifications for image %s", image_id)

            except Exception as e:
                logger.exception("Analysis failed for image %s", image_id)
                errors.append({"image_id": image_id, "error": str(e)})
                failed += 1

            # Update progress
            progress = (i + 1) / total
            await _task_manager.update_progress(task_id, progress)
            task = await _task_manager.get_task(task_id)
            if task:
                task.result = {
                    "completed_count": completed,
                    "failed_count": failed,
                    "total_count": total,
                    "errors": errors,
                }

        # Complete
        final_result = {
            "completed_count": completed,
            "failed_count": failed,
            "total_count": total,
            "errors": errors,
            "segmentation_ids": seg_ids,
        }
        await _task_manager.complete_task(task_id, final_result)

    except Exception as e:
        logger.exception("Batch analysis failed for task %s", task_id)
        await _task_manager.fail_task(task_id, str(e))

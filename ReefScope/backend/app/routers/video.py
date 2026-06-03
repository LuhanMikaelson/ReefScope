import asyncio
import json
import logging
from datetime import datetime, timezone
from pathlib import Path

import cv2
from PIL import Image
from fastapi import APIRouter, Body, Depends, File, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db.database import AsyncSessionLocal
from app.db.models import ProjectVideo, User
from app.dependencies import get_current_user, get_db
from pydantic import BaseModel

from app.models.video import (
    VideoDetailResponse,
    VideoListItem,
    VideoListResponse,
    VideoTaskStatus,
    VideoUploadResponse,
)
from app.services import video_service
from app.services.inference_engine import InferenceEngine
from app.services.online_inference import OnlineInferenceClient
from app.services.task_manager import TaskManager, TaskStatus

logger = logging.getLogger(__name__)
router = APIRouter(tags=["videos"])

video_task_manager = TaskManager()


def _to_list_item(v: ProjectVideo) -> VideoListItem:
    """Convert ProjectVideo model to list item response."""
    return VideoListItem(
        id=v.id,
        filename=v.filename,
        size=v.size,
        sample_fps=v.sample_fps,
        original_fps=v.original_fps,
        duration_seconds=v.duration_seconds,
        sampled_frame_count=v.sampled_frame_count,
        status=v.status,
        task_id=v.task_id,
        uploaded_at=v.uploaded_at,
        processed_at=v.processed_at,
    )


# ── Upload ────────────────────────────────────────────────────────────────────

@router.post(
    "/projects/{project_id}/videos",
    response_model=VideoUploadResponse,
    status_code=201,
)
async def upload_video(
    project_id: str,
    file: UploadFile = File(...),
    sample_fps: float = Query(default=1.0, gt=0.0, le=30.0),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> VideoUploadResponse:
    """Upload a video file. Segmentation is NOT started automatically —
    call POST /videos/analyze with the returned id(s) to begin processing."""
    contents = await file.read()
    try:
        video = await video_service.upload_video(
            db,
            user_id=current_user.id,
            project_id=project_id,
            filename=file.filename or "video",
            content_type=file.content_type or "",
            contents=contents,
            sample_fps=sample_fps,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return VideoUploadResponse(
        id=video.id,
        project_id=video.project_id,
        filename=video.filename,
        size=video.size,
        sample_fps=video.sample_fps,
        task_id=None,
        status="uploaded",
        uploaded_at=video.uploaded_at,
    )


# ── List ──────────────────────────────────────────────────────────────────────

@router.get("/projects/{project_id}/videos", response_model=VideoListResponse)
async def list_videos(
    project_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> VideoListResponse:
    """List videos for a project."""
    videos = await video_service.list_videos(db, project_id, current_user.id)
    items = [_to_list_item(v) for v in videos]
    return VideoListResponse(videos=items, total=len(items))


# ── Analyze ───────────────────────────────────────────────────────────────────

class AnalyzeVideosRequest(BaseModel):
    video_ids: list[str]
    inference_mode: str = "offline"  # "offline" | "online"


class AnalyzeVideosResponse(BaseModel):
    # maps video_id → task_id
    task_ids: dict[str, str]


@router.post("/videos/analyze", response_model=AnalyzeVideosResponse)
async def analyze_videos(
    request: Request,
    body: AnalyzeVideosRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AnalyzeVideosResponse:
    """Trigger segmentation for one or more uploaded videos.
    Returns a mapping of video_id → task_id for status polling."""
    task_ids: dict[str, str] = {}

    for video_id in body.video_ids:
        try:
            video = await video_service.get_video(db, video_id, current_user.id)
        except ValueError:
            raise HTTPException(status_code=404, detail=f"Video {video_id} not found")

        if video.status in ("running", "pending"):
            # Already processing — return the existing task_id
            task_ids[video_id] = video.task_id or ""
            continue

        # (Re-)create a task and kick off segmentation
        task_id = await video_task_manager.create_task()
        video.task_id = task_id
        video.status = "pending"
        # Reset output from any previous run so a re-analyze works cleanly
        video.output_path = None
        video.processed_at = None
        video.sampled_frame_count = None
        video.aggregate_class_stats = None
        await db.commit()

        asyncio.create_task(_run_video_segmentation(request.app, task_id, video_id, body.inference_mode, current_user.id))
        task_ids[video_id] = task_id

    return AnalyzeVideosResponse(task_ids=task_ids)


# ── Detail ────────────────────────────────────────────────────────────────────

@router.get("/videos/{video_id}", response_model=VideoDetailResponse)
async def get_video(
    video_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> VideoDetailResponse:
    """Get details for a single video."""
    try:
        v = await video_service.get_video(db, video_id, current_user.id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    output_available = False
    if v.output_path:
        output_available = (settings.UPLOAD_DIR / v.output_path).exists()

    agg = None
    if v.aggregate_class_stats:
        try:
            agg = json.loads(v.aggregate_class_stats)
        except Exception:
            pass

    return VideoDetailResponse(
        **_to_list_item(v).model_dump(),
        project_id=v.project_id,
        aggregate_class_stats=agg,
        output_available=output_available,
    )


# ── Status ────────────────────────────────────────────────────────────────────

@router.get("/videos/{video_id}/status", response_model=VideoTaskStatus)
async def get_video_status(
    video_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> VideoTaskStatus:
    """Poll for video segmentation task progress."""
    try:
        v = await video_service.get_video(db, video_id, current_user.id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    task = await video_task_manager.get_task(v.task_id) if v.task_id else None

    if task:
        status_val = task.status.value
        progress = task.progress
        error = task.error
    else:
        status_val = v.status
        progress = 1.0 if v.status == "completed" else 0.0
        error = None

    return VideoTaskStatus(
        video_id=video_id,
        status=status_val,
        progress=progress,
        error=error,
    )


# ── Stream original ───────────────────────────────────────────────────────────

@router.get("/videos/{video_id}/original")
async def stream_original_video(
    video_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Stream the original uploaded video file."""
    try:
        v = await video_service.get_video(db, video_id, current_user.id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    input_abs = settings.UPLOAD_DIR / v.input_path
    if not input_abs.exists():
        raise HTTPException(status_code=404, detail="Original file missing from disk")

    ext = Path(v.filename).suffix.lower()
    mime_map = {".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime",
                ".avi": "video/x-msvideo", ".mkv": "video/x-matroska"}
    media_type = mime_map.get(ext, "video/mp4")

    return FileResponse(path=str(input_abs), media_type=media_type, filename=v.filename)


# ── Download ──────────────────────────────────────────────────────────────────

@router.get("/videos/{video_id}/download")
async def download_video(
    video_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Download the segmented output video."""
    try:
        v = await video_service.get_video(db, video_id, current_user.id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    if not v.output_path:
        raise HTTPException(status_code=404, detail="Output video not yet available")

    output_abs = settings.UPLOAD_DIR / v.output_path
    if not output_abs.exists():
        raise HTTPException(status_code=404, detail="Output file missing from disk")

    stem = Path(v.filename).stem
    return FileResponse(
        path=str(output_abs),
        media_type="video/mp4",
        filename=f"{stem}_segmented.mp4",
    )


# ── Delete ────────────────────────────────────────────────────────────────────

@router.delete("/videos/{video_id}", status_code=204)
async def delete_video(
    video_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete a video and its output."""
    try:
        await video_service.delete_video(db, video_id, current_user.id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


# ── Background task ───────────────────────────────────────────────────────────

async def _run_video_segmentation(
    app, task_id: str, video_id: str, inference_mode: str = "offline", user_id: str = ""
) -> None:
    """
    Background coroutine for streaming video segmentation.
    Opens its own DB session because the request session is closed on return.
    Processes frames one at a time to keep memory constant.
    Supports both offline (local model) and online (HF API) inference modes.
    """
    async with AsyncSessionLocal() as db:
        try:
            from sqlalchemy import select
            result = await db.execute(
                select(ProjectVideo).where(ProjectVideo.id == video_id)
            )
            video = result.scalar_one_or_none()
            if video is None:
                await video_task_manager.fail_task(task_id, "Video record not found")
                return

            video.status = "running"
            await db.commit()

            input_abs = settings.UPLOAD_DIR / video.input_path
            output_abs = settings.UPLOAD_DIR / "videos" / video_id / "output.mp4"

            # Set up the appropriate inference backend.
            # Use a separate session for token retrieval — same pattern as _run_online_inference
            # in inference.py — to avoid state conflicts with the video session.
            use_online = inference_mode == "online"
            from app.services import settings_service
            async with AsyncSessionLocal() as token_db:
                hf_token = await settings_service.get_decrypted_hf_token(token_db, user_id)
            logger.info("HF token retrieved: %s", "present" if hf_token else "MISSING")
            if use_online:
                online_client = OnlineInferenceClient(api_token=hf_token)
                engine = None
            else:
                online_client = None
                app.state.model_manager.load_model(token=hf_token)
                engine = InferenceEngine(app.state.model_manager)
            loop = asyncio.get_event_loop()

            # Read video metadata once before streaming
            original_fps, duration_seconds, total_frames = await loop.run_in_executor(
                None, video_service.get_video_metadata, input_abs
            )

            per_frame_stats: list[dict] = []
            writer: cv2.VideoWriter | None = None
            sampled_count = 0

            # Stream frames: extract → segment → blend → write → discard
            frame_gen = video_service.iter_sampled_frames(input_abs, video.sample_fps)

            for i, estimated_total, frame_bgr in frame_gen:
                pil_img = Image.fromarray(
                    cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2RGB)
                )

                if use_online:
                    # Online: already async, runs on the event loop directly
                    _, color_overlay, class_stats = await online_client.segment_image(pil_img)
                else:
                    # Offline: blocking CPU/GPU call — push to thread executor
                    _, color_overlay, class_stats = await loop.run_in_executor(
                        None, engine.segment_image, pil_img
                    )
                per_frame_stats.append(class_stats)

                # Lazy-init writer on first frame (need frame dimensions)
                if writer is None:
                    h, w = frame_bgr.shape[:2]
                    fourcc = cv2.VideoWriter_fourcc(*"mp4v")
                    writer = cv2.VideoWriter(
                        str(output_abs), fourcc, video.sample_fps, (w, h)
                    )

                await loop.run_in_executor(
                    None, video_service.write_frame, writer, frame_bgr, color_overlay
                )
                sampled_count += 1

                progress = (i + 1) / max(estimated_total, 1)
                await video_task_manager.update_progress(task_id, progress)

            if writer is not None:
                writer.release()

            # Persist results
            rel_output = str(output_abs.relative_to(settings.UPLOAD_DIR))
            video.output_path = rel_output
            video.original_fps = original_fps
            video.duration_seconds = duration_seconds
            video.total_frames = total_frames
            video.sampled_frame_count = sampled_count
            video.aggregate_class_stats = json.dumps(
                video_service.aggregate_class_stats(per_frame_stats)
            )
            video.status = "completed"
            video.processed_at = datetime.now(timezone.utc)
            await db.commit()

            # Compute health alerts from aggregate coverage and persist as notifications
            try:
                from app.services import health_service, notification_service, project_service
                agg_stats = video_service.aggregate_class_stats(per_frame_stats)
                coverage_by_id = {cid: v["mean_percentage"] for cid, v in agg_stats.items()}
                if coverage_by_id:
                    health = health_service.assess_image_health(video_id, coverage_by_id)
                    logger.info(
                        "Video %s health assessment: score=%.1f alerts=%d",
                        video_id, health.score, len(health.alerts),
                    )
                    if health.alerts:
                        project = await project_service.get_project(db, user_id, video.project_id)
                        await notification_service.create_notifications(
                            db, user_id, video.project_id, project.name, health.alerts
                        )
                        logger.info(
                            "Created %d notification(s) for video %s", len(health.alerts), video_id
                        )
                    else:
                        logger.info(
                            "No alert thresholds crossed for video %s — no notifications created",
                            video_id,
                        )
                else:
                    logger.warning(
                        "Video %s produced empty coverage stats — skipping notification", video_id
                    )
            except Exception:
                logger.exception("Failed to persist notifications for video %s", video_id)

            await video_task_manager.complete_task(task_id, {"video_id": video_id})
            logger.info("Video segmentation completed: %s", video_id)

        except Exception as exc:
            logger.exception("Video segmentation failed for %s", video_id)
            try:
                from sqlalchemy import select as sel
                res = await db.execute(sel(ProjectVideo).where(ProjectVideo.id == video_id))
                v = res.scalar_one_or_none()
                if v:
                    v.status = "failed"
                    await db.commit()
            except Exception:
                pass
            await video_task_manager.fail_task(task_id, str(exc))

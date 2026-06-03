import json
import logging
import shutil
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db.models import Project, ProjectVideo

logger = logging.getLogger(__name__)

# Browsers and OS file pickers report different MIME types for the same format:
#   AVI  → video/x-msvideo OR video/avi
#   MOV  → video/quicktime
#   MKV  → video/x-matroska OR video/mkv
#   WebM → video/webm
# We accept anything with a video/ prefix and validate by extension as the fallback.
ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".avi", ".mov", ".mkv", ".webm"}
MAX_VIDEO_SIZE_BYTES = 2 * 1024 * 1024 * 1024  # 2 GB


def _video_dir(video_id: str) -> Path:
    return settings.UPLOAD_DIR / "videos" / video_id


def _input_path(video_id: str, extension: str) -> Path:
    return _video_dir(video_id) / f"input{extension}"


def _output_path(video_id: str) -> Path:
    return _video_dir(video_id) / "output.mp4"


async def upload_video(
    db: AsyncSession,
    user_id: str,
    project_id: str,
    filename: str,
    content_type: str,
    contents: bytes,
    sample_fps: float = 1.0,
) -> ProjectVideo:
    """Validate video, save to disk, create DB record. Does not start processing."""
    # Validate extension first (most reliable signal)
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_VIDEO_EXTENSIONS:
        raise ValueError(
            f"Unsupported file extension '{ext}'. "
            f"Allowed: {', '.join(sorted(ALLOWED_VIDEO_EXTENSIONS))}"
        )

    # Validate MIME type — accept anything starting with video/ since browsers
    # report different subtypes for the same container (e.g. video/avi vs video/x-msvideo).
    if content_type and not content_type.startswith("video/"):
        raise ValueError(
            f"Expected a video file but received content type '{content_type}'."
        )

    # Validate size
    if len(contents) > MAX_VIDEO_SIZE_BYTES:
        raise ValueError(
            f"Video exceeds maximum allowed size of {MAX_VIDEO_SIZE_BYTES // (1024**3)} GB"
        )

    # Validate sample_fps
    if not (0.0 < sample_fps <= 30.0):
        raise ValueError("sample_fps must be between 0.0 (exclusive) and 30.0 (inclusive)")

    # Validate project ownership
    result = await db.execute(
        select(Project).where(Project.id == project_id, Project.user_id == user_id)
    )
    project = result.scalar_one_or_none()
    if project is None:
        raise ValueError("Project not found or access denied")

    # Build a temporary video record to get its ID for directory naming
    video = ProjectVideo(
        project_id=project_id,
        user_id=user_id,
        filename=filename,
        size=len(contents),
        sample_fps=sample_fps,
        input_path="",  # filled below once we know the ID
        status="uploaded",
    )
    db.add(video)
    await db.flush()  # generates video.id without committing

    # Save to disk
    vid_dir = _video_dir(video.id)
    vid_dir.mkdir(parents=True, exist_ok=True)
    abs_input = _input_path(video.id, ext)
    abs_input.write_bytes(contents)

    # Store relative path
    video.input_path = str(abs_input.relative_to(settings.UPLOAD_DIR))
    await db.commit()
    await db.refresh(video)
    return video


def get_video_metadata(input_abs: Path) -> tuple[float, float, int]:
    """Return (original_fps, duration_seconds, total_frames) without reading all frames."""
    cap = cv2.VideoCapture(str(input_abs))
    if not cap.isOpened():
        raise ValueError(f"Cannot open video file: {input_abs}")
    original_fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    duration_seconds = total_frames / original_fps if original_fps else 0.0
    cap.release()
    return original_fps, duration_seconds, total_frames


def iter_sampled_frames(input_abs: Path, sample_fps: float):
    """
    Generator yielding (frame_index_in_sample, estimated_total, frame_bgr) tuples.
    Reads one frame at a time to keep memory usage constant.
    """
    cap = cv2.VideoCapture(str(input_abs))
    if not cap.isOpened():
        raise ValueError(f"Cannot open video file: {input_abs}")

    original_fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    frame_interval = max(1, round(original_fps / sample_fps))
    sample_indices = list(range(0, total_frames, frame_interval))
    estimated_total = len(sample_indices)

    try:
        for i, idx in enumerate(sample_indices):
            cap.set(cv2.CAP_PROP_POS_FRAMES, idx)
            ret, frame = cap.read()
            if ret:
                yield i, estimated_total, frame
    finally:
        cap.release()


def write_frame(
    writer: cv2.VideoWriter,
    frame_bgr: np.ndarray,
    overlay_rgb: np.ndarray,
    alpha: float = 0.55,
) -> None:
    """Blend segmentation overlay onto the frame and write to VideoWriter."""
    overlay_bgr = cv2.cvtColor(overlay_rgb, cv2.COLOR_RGB2BGR)
    # Ensure overlay matches frame dimensions
    if overlay_bgr.shape[:2] != frame_bgr.shape[:2]:
        overlay_bgr = cv2.resize(overlay_bgr, (frame_bgr.shape[1], frame_bgr.shape[0]))
    blended = cv2.addWeighted(frame_bgr, 1 - alpha, overlay_bgr, alpha, 0)
    writer.write(blended)


def aggregate_class_stats(per_frame_stats: list[dict]) -> dict:
    """Average class coverage percentages across all frames."""
    if not per_frame_stats:
        return {}

    totals: dict[str, dict] = {}
    n = len(per_frame_stats)

    for frame_stats in per_frame_stats:
        for class_id, info in frame_stats.items():
            if class_id not in totals:
                totals[class_id] = {"name": info.get("name", class_id), "sum_pct": 0.0}
            totals[class_id]["sum_pct"] += info.get("percentage", 0.0)

    return {
        class_id: {
            "name": v["name"],
            "mean_percentage": round(v["sum_pct"] / n, 4),
        }
        for class_id, v in totals.items()
    }


async def list_videos(
    db: AsyncSession, project_id: str, user_id: str
) -> list[ProjectVideo]:
    result = await db.execute(
        select(ProjectVideo)
        .where(ProjectVideo.project_id == project_id, ProjectVideo.user_id == user_id)
        .order_by(ProjectVideo.uploaded_at.desc())
    )
    return list(result.scalars().all())


async def get_video(
    db: AsyncSession, video_id: str, user_id: str
) -> ProjectVideo:
    result = await db.execute(
        select(ProjectVideo).where(
            ProjectVideo.id == video_id, ProjectVideo.user_id == user_id
        )
    )
    video = result.scalar_one_or_none()
    if video is None:
        raise ValueError("Video not found or access denied")
    return video


async def delete_video(
    db: AsyncSession, video_id: str, user_id: str
) -> None:
    video = await get_video(db, video_id, user_id)
    vid_dir = _video_dir(video_id)
    await db.delete(video)
    await db.commit()
    if vid_dir.exists():
        shutil.rmtree(vid_dir, ignore_errors=True)

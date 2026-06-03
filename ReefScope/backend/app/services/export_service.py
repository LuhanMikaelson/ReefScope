"""Project export service.

Batch-loads all project tree data (metadata, images, segmentations, reports)
and structures it for frontend ZIP assembly via JSZip.
"""

from __future__ import annotations

import base64
import json
import logging
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db.models import Project, ProjectImage, ProjectVideo, Report, Segmentation
from app.models.export import (
    ExportImageData,
    ExportProjectNode,
    ExportReportData,
    ExportSegmentationData,
    ExportVideoData,
    ProjectExportResponse,
)

logger = logging.getLogger(__name__)


async def build_project_export(
    db: AsyncSession,
    user_id: str,
    project_id: str,
    include_subproject_ids: set[str] | None = None,
) -> ProjectExportResponse:
    """
    Build a complete export of a project tree for ZIP packaging.

    This function batch-loads all necessary data (projects, images, segmentations, 
    and reports) using minimal database queries. It then
    structures the data into a hierarchical format suitable for the frontend.

    Args:
        db (AsyncSession): The active asynchronous database session.
        user_id (str): The ID of the user requesting the export.
        project_id (str): The ID of the root project to export.

    Returns:
        ProjectExportResponse: The structured export data containing the project tree.
    """
    from app.services import project_service

    # 1. Verify ownership and get root project
    root_project = await project_service.get_project(db, user_id, project_id)

    # 2. Get all descendant IDs
    descendant_ids = await project_service._collect_descendant_ids(db, project_id)
    all_project_ids = [project_id] + descendant_ids

    # Filter to only requested subprojects (root always included)
    if include_subproject_ids is not None:
        all_project_ids = [
            pid for pid in all_project_ids
            if pid == project_id or pid in include_subproject_ids
        ]

    # 3. Load all projects in one query
    stmt = select(Project).where(
        Project.id.in_(all_project_ids),
        Project.user_id == user_id,
    )
    result = await db.execute(stmt)
    all_projects = {p.id: p for p in result.scalars().all()}

    # Build parent -> children map
    child_map: dict[str | None, list[Project]] = {}
    for p in all_projects.values():
        child_map.setdefault(p.parent_id, []).append(p)

    # 4. Load all images for all projects
    img_stmt = select(ProjectImage).where(
        ProjectImage.project_id.in_(all_project_ids),
        ProjectImage.user_id == user_id,
    )
    img_result = await db.execute(img_stmt)
    all_images = list(img_result.scalars().all())

    images_by_project: dict[str, list[ProjectImage]] = {}
    for img in all_images:
        images_by_project.setdefault(img.project_id, []).append(img)

    # 5. Load all segmentations
    all_image_ids = [img.id for img in all_images]
    segs_by_project: dict[str, list[Segmentation]] = {}

    if all_image_ids:
        seg_stmt = select(Segmentation).where(
            Segmentation.image_id.in_(all_image_ids),
            Segmentation.user_id == user_id,
        )
        seg_result = await db.execute(seg_stmt)
        all_segs = list(seg_result.scalars().all())

        # Map image_id -> project_id
        img_to_project = {img.id: img.project_id for img in all_images}
        for seg in all_segs:
            pid = img_to_project.get(seg.image_id)
            if pid:
                segs_by_project.setdefault(pid, []).append(seg)

    # 6. Load all reports
    rpt_stmt = select(Report).where(
        Report.project_id.in_(all_project_ids),
        Report.user_id == user_id,
    )
    rpt_result = await db.execute(rpt_stmt)
    all_reports = list(rpt_result.scalars().all())

    reports_by_project: dict[str, list[Report]] = {}
    for rpt in all_reports:
        reports_by_project.setdefault(rpt.project_id, []).append(rpt)

    # 7. Load all videos
    vid_stmt = select(ProjectVideo).where(
        ProjectVideo.project_id.in_(all_project_ids),
        ProjectVideo.user_id == user_id,
    )
    vid_result = await db.execute(vid_stmt)
    all_videos = list(vid_result.scalars().all())

    videos_by_project: dict[str, list[ProjectVideo]] = {}
    for vid in all_videos:
        videos_by_project.setdefault(vid.project_id, []).append(vid)

    # 8. Recursively build tree
    root_node = _build_node(
        root_project, child_map, images_by_project,
        segs_by_project, reports_by_project, videos_by_project,
        allowed_ids=set(all_project_ids) if include_subproject_ids is not None else None,
    )

    logger.info(
        "Built export for project %s: %d projects, %d images, %d segmentations, %d reports, %d videos",
        project_id, len(all_projects), len(all_images),
        sum(len(v) for v in segs_by_project.values()),
        len(all_reports), len(all_videos),
    )

    return ProjectExportResponse(
        exported_at=datetime.now(timezone.utc).isoformat(),
        root=root_node,
    )


def _build_node(
    project: Project,
    child_map: dict[str | None, list[Project]],
    images_by_project: dict[str, list[ProjectImage]],
    segs_by_project: dict[str, list[Segmentation]],
    reports_by_project: dict[str, list[Report]],
    videos_by_project: dict[str, list[ProjectVideo]],
    allowed_ids: set[str] | None = None,
) -> ExportProjectNode:
    """
    Recursively build an export node for a project and its descendants.

    Args:
        project (Project): The current project node being built.
        child_map (dict): A mapping of parent project IDs to their direct children.
        images_by_project (dict): A mapping of project IDs to their associated images.
        segs_by_project (dict): A mapping of project IDs to their associated segmentations.
        reports_by_project (dict): A mapping of project IDs to their associated reports.

    Returns:
        ExportProjectNode: The fully constructed node including all descendant data.
    """
    # Convert images
    images = []
    for img in images_by_project.get(project.id, []):
        images.append(ExportImageData(
            id=img.id,
            filename=img.filename,
            size=img.size,
            dimensions=_parse_json(img.dimensions) or {},
            metadata_json=_parse_json(img.metadata_json),
            image_base64=base64.b64encode(img.blob).decode("utf-8"),
            uploaded_at=img.uploaded_at,
        ))

    # Convert segmentations
    segmentations = []
    for seg in segs_by_project.get(project.id, []):
        segmentations.append(ExportSegmentationData(
            id=seg.id,
            image_id=seg.image_id,
            coverage=_parse_json(seg.coverage) or {},
            class_distribution=_parse_json(seg.class_distribution) or [],
            inference_mode=seg.inference_mode,
            processing_time=seg.processing_time,
            analyzed_at=seg.analyzed_at,
        ))

    # Convert reports
    reports = []
    for rpt in reports_by_project.get(project.id, []):
        reports.append(ExportReportData(
            id=rpt.id,
            report_type=rpt.report_type,
            content=_parse_json(rpt.content) or {},
            format=rpt.format,
            metadata_json=_parse_json(rpt.metadata_json),
            generated_at=rpt.generated_at,
        ))

    # Convert videos (read binary from filesystem)
    videos = []
    for vid in videos_by_project.get(project.id, []):
        video_path = settings.UPLOAD_DIR / vid.input_path
        if not video_path.exists():
            logger.warning("Video file missing for %s at %s, skipping", vid.id, video_path)
            continue
        video_bytes = video_path.read_bytes()

        output_b64: str | None = None
        if vid.output_path:
            output_path = settings.UPLOAD_DIR / vid.output_path
            if output_path.exists():
                output_b64 = base64.b64encode(output_path.read_bytes()).decode("utf-8")

        videos.append(ExportVideoData(
            id=vid.id,
            filename=vid.filename,
            size=vid.size,
            sample_fps=vid.sample_fps,
            original_fps=vid.original_fps,
            duration_seconds=vid.duration_seconds,
            total_frames=vid.total_frames,
            sampled_frame_count=vid.sampled_frame_count,
            aggregate_class_stats=_parse_json(vid.aggregate_class_stats),
            status=vid.status,
            uploaded_at=vid.uploaded_at,
            processed_at=vid.processed_at,
            video_base64=base64.b64encode(video_bytes).decode("utf-8"),
            output_base64=output_b64,
        ))

    # Recurse into children (skip those not in the allowed set)
    children = []
    for child in child_map.get(project.id, []):
        if allowed_ids is not None and child.id not in allowed_ids:
            continue
        children.append(_build_node(
            child, child_map, images_by_project,
            segs_by_project, reports_by_project, videos_by_project,
            allowed_ids=allowed_ids,
        ))

    return ExportProjectNode(
        id=project.id,
        name=project.name,
        parent_id=project.parent_id,
        location=_parse_json(project.location),
        ph=project.ph,
        temperature=project.temperature,
        date_range=_parse_json(project.date_range),
        health_scoring_enabled=project.health_scoring_enabled,
        weights=_parse_json(project.weights),
        image_count=project.image_count,
        created_at=project.created_at,
        updated_at=project.updated_at,
        images=images,
        segmentations=segmentations,
        reports=reports,
        videos=videos,
        children=children,
    )


def _parse_json(value: str | None) -> dict | list | None:
    """
    Parse a JSON string field safely, returning None on failure.

    Args:
        value (str | None): The JSON string to parse.

    Returns:
        dict | list | None: The parsed JSON object (dict, list, etc.), or None if parsing fails.
    """
    if not value:
        return None
    if isinstance(value, (dict, list)):
        return value
    try:
        return json.loads(value)
    except (json.JSONDecodeError, TypeError):
        return None

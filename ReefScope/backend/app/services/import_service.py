"""Project import service.

Reverses the export: receives a ProjectExportData JSON tree and recursively
creates projects, images, segmentations, and reports with fresh UUIDs.
"""

from __future__ import annotations

import base64
import binascii
import json
import logging
import uuid
from datetime import datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db.models import Project, ProjectImage, ProjectVideo, Report, Segmentation
from app.models.export import ExportProjectNode
from app.models.import_models import (
    ImportedEntityCounts,
    ProjectImportRequest,
    ProjectImportResponse,
)
from app.services.image_service import generate_thumbnail
from app.services.project_service import MAX_NESTING_DEPTH, get_nesting_depth

logger = logging.getLogger(__name__)


async def import_project_tree(
    db: AsyncSession,
    user_id: str,
    request: ProjectImportRequest,
) -> ProjectImportResponse:
    """
    Import an exported project tree, creating all entities with fresh IDs.

    Validates the export compatibility and maximum nesting depth before
    recursively importing projects, images, segmentations, and reports.

    Args:
        db (AsyncSession): The asynchronous database session.
        user_id (str): The ID of the user performing the import.
        request (ProjectImportRequest): The request payload containing the tree.

    Returns:
        ProjectImportResponse: The root project ID and counts of imported entities.

    Raises:
        ValueError: If export version or app is unsupported, or depth exceeded.
    """

    # 1. Validate compatibility
    if request.version != "1.0":
        raise ValueError(f"Unsupported export version: {request.version}")
    if request.app != "ReefScope":
        raise ValueError(f"Unsupported app: {request.app}")

    # 2. Calculate import tree depth
    tree_depth = _calculate_tree_depth(request.root)

    # 3. Validate parent + nesting depth
    actual_parent_id = request.parent_id
    if actual_parent_id:
        from app.services.project_service import _get_owned_project

        await _get_owned_project(db, user_id, actual_parent_id)
        base_depth = await get_nesting_depth(db, actual_parent_id)
        if base_depth + tree_depth > MAX_NESTING_DEPTH:
            raise ValueError(
                f"Import would exceed maximum nesting depth of {MAX_NESTING_DEPTH}. "
                f"Current depth: {base_depth}, import tree depth: {tree_depth}"
            )
    else:
        if tree_depth > MAX_NESTING_DEPTH:
            raise ValueError(
                f"Import tree depth ({tree_depth}) exceeds maximum ({MAX_NESTING_DEPTH})"
            )

    # 4. Recursively import
    counts = ImportedEntityCounts()
    root_id = _import_node(db, user_id, request.root, actual_parent_id, counts)

    # 5. Single commit — atomic transaction
    await db.commit()

    logger.info(
        "Imported project tree %s for user %s: %d projects, %d images, "
        "%d segmentations, %d reports, %d videos",
        root_id,
        user_id,
        counts.projects,
        counts.images,
        counts.segmentations,
        counts.reports,
        counts.videos,
    )

    return ProjectImportResponse(root_project_id=root_id, counts=counts)


def _calculate_tree_depth(node: ExportProjectNode) -> int:
    """
    Calculate the maximum nesting depth of an export tree.
    
    Args:
        node (ExportProjectNode): The root node of the export tree.
        
    Returns:
        int: The maximum depth of the tree (1 for a single node without children).
    """
    if not node.children:
        return 1
    return 1 + max(_calculate_tree_depth(child) for child in node.children)


def _import_node(
    db: AsyncSession,
    user_id: str,
    node: ExportProjectNode,
    parent_id: str | None,
    counts: ImportedEntityCounts,
) -> str:
    """
    Recursively import one project node and its children.
    
    Args:
        db (AsyncSession): The database session.
        user_id (str): The ID of the user performing the import.
        node (ExportProjectNode): The current project node in the export tree.
        parent_id (str | None): The parent project ID, or None if root.
        counts (ImportedEntityCounts): Mutable tracker for imported entity counts.
        
    Returns:
        str: The newly generated UUID string for the imported project.
    Raises:
        ValueError: If an image fails to decode from base64.
    """

    # --- Create project ---
    new_project_id = str(uuid.uuid4())
    project = Project(
        id=new_project_id,
        user_id=user_id,
        parent_id=parent_id,
        name=node.name,
        location=_to_json(node.location),
        ph=node.ph,
        temperature=node.temperature,
        date_range=_to_json(node.date_range),
        health_scoring_enabled=node.health_scoring_enabled,
        weights=_to_json(node.weights),
        image_count=len(node.images),
    )
    db.add(project)
    counts.projects += 1

    # --- Import images + build old→new ID mapping ---
    image_id_map: dict[str, str] = {}
    for img_data in node.images:
        new_image_id = str(uuid.uuid4())
        image_id_map[img_data.id] = new_image_id

        try:
            image_bytes = base64.b64decode(img_data.image_base64)
        except binascii.Error as e:
            raise ValueError(f"Invalid base64 encoding for image {img_data.filename}") from e
        
        thumbnail_bytes = generate_thumbnail(image_bytes)

        image = ProjectImage(
            id=new_image_id,
            project_id=new_project_id,
            user_id=user_id,
            filename=img_data.filename,
            blob=image_bytes,
            thumbnail=thumbnail_bytes,
            size=img_data.size,
            dimensions=_to_json(img_data.dimensions) or "{}",
            metadata_json=_to_json(img_data.metadata_json),
            uploaded_at=_parse_datetime(img_data.uploaded_at),
        )
        db.add(image)
        counts.images += 1

    # --- Import segmentations (with remapped image IDs) ---
    for seg_data in node.segmentations:
        new_image_id = image_id_map.get(seg_data.image_id)
        if not new_image_id:
            logger.warning(
                "Skipping segmentation %s: image_id %s not found in import",
                seg_data.id,
                seg_data.image_id,
            )
            continue

        new_seg_id = str(uuid.uuid4())
        seg = Segmentation(
            id=new_seg_id,
            image_id=new_image_id,
            user_id=user_id,
            compressed_mask="",  # Masks not included in export data
            coverage=_to_json(seg_data.coverage) or "{}",
            class_distribution=_to_json(seg_data.class_distribution) or "[]",
            inference_mode=seg_data.inference_mode,
            processing_time=seg_data.processing_time,
            analyzed_at=_parse_datetime(seg_data.analyzed_at),
        )
        db.add(seg)
        counts.segmentations += 1

    # --- Import reports ---
    for rpt_data in node.reports:
        new_rpt_id = str(uuid.uuid4())
        report = Report(
            id=new_rpt_id,
            project_id=new_project_id,
            user_id=user_id,
            report_type=rpt_data.report_type,
            content=_to_json(rpt_data.content) or "{}",
            format=rpt_data.format,
            metadata_json=_to_json(rpt_data.metadata_json),
            generated_at=_parse_datetime(rpt_data.generated_at),
        )
        db.add(report)
        counts.reports += 1

    # --- Import videos (write bytes back to filesystem) ---
    for vid_data in node.videos:
        new_video_id = str(uuid.uuid4())
        ext = "." + vid_data.filename.rsplit(".", 1)[-1].lower() if "." in vid_data.filename else ".mp4"
        video_dir = settings.UPLOAD_DIR / "videos" / new_video_id
        video_dir.mkdir(parents=True, exist_ok=True)
        input_file = video_dir / f"input{ext}"

        try:
            video_bytes = base64.b64decode(vid_data.video_base64)
        except binascii.Error as e:
            raise ValueError(f"Invalid base64 encoding for video {vid_data.filename}") from e

        input_file.write_bytes(video_bytes)
        rel_input_path = str(input_file.relative_to(settings.UPLOAD_DIR))

        # Restore output (overlay) video if analysis was completed
        rel_output_path: str | None = None
        if vid_data.output_base64:
            try:
                output_bytes = base64.b64decode(vid_data.output_base64)
                output_file = video_dir / "output.mp4"
                output_file.write_bytes(output_bytes)
                rel_output_path = str(output_file.relative_to(settings.UPLOAD_DIR))
            except (binascii.Error, OSError) as e:
                logger.warning("Failed to restore output video for %s: %s", vid_data.filename, e)

        video = ProjectVideo(
            id=new_video_id,
            project_id=new_project_id,
            user_id=user_id,
            filename=vid_data.filename,
            input_path=rel_input_path,
            output_path=rel_output_path,
            size=vid_data.size,
            sample_fps=vid_data.sample_fps,
            original_fps=vid_data.original_fps,
            duration_seconds=vid_data.duration_seconds,
            total_frames=vid_data.total_frames,
            sampled_frame_count=vid_data.sampled_frame_count,
            aggregate_class_stats=_to_json(vid_data.aggregate_class_stats),
            status=vid_data.status if rel_output_path or vid_data.status == "uploaded" else "uploaded",
            task_id=None,
            uploaded_at=_parse_datetime(vid_data.uploaded_at),
            processed_at=_parse_datetime(vid_data.processed_at) if vid_data.processed_at else None,
        )
        db.add(video)
        counts.videos += 1

    # --- Recurse into children ---
    for child_node in node.children:
        _import_node(db, user_id, child_node, new_project_id, counts)

    return new_project_id


def _to_json(value: object) -> str | None:
    """
    Convert a dictionary, list, or string to a JSON string for DB storage.
    
    Args:
        value (object): The value to convert.
        
    Returns:
        str | None: The JSON string representation, or None if input is None.
    """
    if value is None:
        return None
    if isinstance(value, str):
        return value
    return json.dumps(value)


def _parse_datetime(value: datetime | str) -> datetime:
    """
    Parse a datetime from either a datetime object or an ISO-8601 string.
    
    Args:
        value (datetime | str): The datetime object or string to parse.
        
    Returns:
        datetime: The parsed datetime object.
    """
    if isinstance(value, datetime):
        return value
    return datetime.fromisoformat(value)

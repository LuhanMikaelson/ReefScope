import base64
import logging
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from sqlalchemy import func
from app.db.models import ProjectImage, ProjectVideo, Segmentation, User
from app.dependencies import get_current_user
from app.models.project import (
    ApplyMetadataRequest,
    ApplyMetadataResponse,
    DeleteSummary,
    InheritedMetadata,
    ProjectAncestor,
    ProjectCreate,
    ProjectListResponse,
    ProjectResponse,
    ProjectUpdate,
)
from app.models.export import ProjectExportResponse
from app.models.import_models import ProjectImportRequest, ProjectImportResponse
from app.services import export_service, import_service, project_service

logger = logging.getLogger(__name__)
router = APIRouter(tags=["projects"])


async def _get_image_count(db: AsyncSession, project_id: str) -> int:
    """Count actual images belonging to a project (source of truth)."""
    stmt = select(func.count()).select_from(ProjectImage).where(
        ProjectImage.project_id == project_id
    )
    result = await db.execute(stmt)
    return result.scalar_one() or 0


async def _get_analyzed_count(db: AsyncSession, project_id: str) -> int:
    """Count images in a project that have a segmentation result."""
    stmt = (
        select(func.count())
        .select_from(Segmentation)
        .join(ProjectImage, Segmentation.image_id == ProjectImage.id)
        .where(ProjectImage.project_id == project_id)
    )
    result = await db.execute(stmt)
    return result.scalar_one() or 0


async def _get_video_count(db: AsyncSession, project_id: str) -> int:
    """Count videos belonging to a project."""
    stmt = select(func.count()).select_from(ProjectVideo).where(
        ProjectVideo.project_id == project_id
    )
    result = await db.execute(stmt)
    return result.scalar_one() or 0


async def _get_analyzed_video_count(db: AsyncSession, project_id: str) -> int:
    """Count videos in a project that have completed analysis."""
    stmt = select(func.count()).select_from(ProjectVideo).where(
        ProjectVideo.project_id == project_id,
        ProjectVideo.status == "completed",
    )
    result = await db.execute(stmt)
    return result.scalar_one() or 0


@router.post("", response_model=ProjectResponse, status_code=201)
async def create_project(
    body: ProjectCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProjectResponse:
    """Create a new project or subproject."""
    try:
        project = await project_service.create_project(
            db,
            current_user.id,
            name=body.name,
            parent_id=body.parent_id,
            description=body.description,
            location=body.location,
            ph=body.ph,
            temperature=body.temperature,
            date_range=body.date_range,
            health_scoring_enabled=body.health_scoring_enabled,
            weights=body.weights,
        )
        children_count = await project_service.get_children_count(db, project.id)
        resp = ProjectResponse.model_validate(project)
        resp.children_count = children_count
        return resp
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/import", response_model=ProjectImportResponse, status_code=201)
async def import_project(
    body: ProjectImportRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProjectImportResponse:
    """Import a previously exported project tree."""
    try:
        return await import_service.import_project_tree(
            db, current_user.id, body
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("", response_model=ProjectListResponse)
async def list_projects(
    parent_id: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProjectListResponse:
    """List projects for the current user."""
    projects = await project_service.list_projects(db, current_user.id, parent_id)
    items = []
    for p in projects:
        cc = await project_service.get_children_count(db, p.id)
        ic = await _get_image_count(db, p.id)
        ac = await _get_analyzed_count(db, p.id)
        vc = await _get_video_count(db, p.id)
        avc = await _get_analyzed_video_count(db, p.id)
        resp = ProjectResponse.model_validate(p)
        resp.children_count = cc
        resp.image_count = ic
        resp.analyzed_count = ac
        resp.video_count = vc
        resp.analyzed_video_count = avc
        # Prefer user-uploaded cover_image; fall back to first sample thumbnail
        if p.cover_image:
            resp.cover_thumbnail = base64.b64encode(p.cover_image).decode("utf-8")
        else:
            thumb_stmt = (
                select(ProjectImage.thumbnail)
                .where(ProjectImage.project_id == p.id)
                .order_by(ProjectImage.uploaded_at.asc())
                .limit(1)
            )
            thumb_result = await db.execute(thumb_stmt)
            thumb_row = thumb_result.scalar_one_or_none()
            if thumb_row:
                resp.cover_thumbnail = base64.b64encode(thumb_row).decode("utf-8")
        items.append(resp)
    return ProjectListResponse(projects=items, total=len(items))


@router.get("/{project_id}", response_model=ProjectResponse)
async def get_project(
    project_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProjectResponse:
    """Get detailed information for a single project."""
    try:
        project = await project_service.get_project(db, current_user.id, project_id)
        cc = await project_service.get_children_count(db, project.id)
        ic = await _get_image_count(db, project.id)
        ac = await _get_analyzed_count(db, project.id)
        vc = await _get_video_count(db, project.id)
        avc = await _get_analyzed_video_count(db, project.id)
        resp = ProjectResponse.model_validate(project)
        resp.children_count = cc
        resp.image_count = ic
        resp.analyzed_count = ac
        resp.video_count = vc
        resp.analyzed_video_count = avc
        # Prefer user-uploaded cover_image; fall back to first sample thumbnail
        if project.cover_image:
            resp.cover_thumbnail = base64.b64encode(project.cover_image).decode("utf-8")
        else:
            thumb_stmt = (
                select(ProjectImage.thumbnail)
                .where(ProjectImage.project_id == project.id)
                .order_by(ProjectImage.uploaded_at.asc())
                .limit(1)
            )
            thumb_result = await db.execute(thumb_stmt)
            thumb_row = thumb_result.scalar_one_or_none()
            if thumb_row:
                resp.cover_thumbnail = base64.b64encode(thumb_row).decode("utf-8")
        return resp
    except ValueError:
        raise HTTPException(status_code=404, detail="Project not found")


@router.get("/{project_id}/children", response_model=ProjectListResponse)
async def get_project_children(
    project_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProjectListResponse:
    """List all immediate subprojects (children) of a specific project."""
    try:
        await project_service.get_project(db, current_user.id, project_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Project not found")

    children = await project_service.list_projects(db, current_user.id, project_id)
    items = []
    for p in children:
        cc = await project_service.get_children_count(db, p.id)
        ac = await _get_analyzed_count(db, p.id)
        vc = await _get_video_count(db, p.id)
        avc = await _get_analyzed_video_count(db, p.id)
        resp = ProjectResponse.model_validate(p)
        resp.children_count = cc
        resp.analyzed_count = ac
        resp.video_count = vc
        resp.analyzed_video_count = avc
        if p.cover_image:
            resp.cover_thumbnail = base64.b64encode(p.cover_image).decode("utf-8")
        else:
            thumb_stmt = (
                select(ProjectImage.thumbnail)
                .where(ProjectImage.project_id == p.id)
                .order_by(ProjectImage.uploaded_at.asc())
                .limit(1)
            )
            thumb_result = await db.execute(thumb_stmt)
            thumb_row = thumb_result.scalar_one_or_none()
            if thumb_row:
                resp.cover_thumbnail = base64.b64encode(thumb_row).decode("utf-8")
        items.append(resp)
    return ProjectListResponse(projects=items, total=len(items))


@router.get("/{project_id}/ancestors", response_model=list[ProjectAncestor])
async def get_project_ancestors(
    project_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[ProjectAncestor]:
    """Get the ancestor chain for a project (useful for breadcrumbs)."""
    try:
        await project_service.get_project(db, current_user.id, project_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Project not found")

    ancestors = await project_service.get_ancestors(db, project_id)
    return [ProjectAncestor(**a) for a in ancestors]


@router.get("/{project_id}/inherited-metadata", response_model=InheritedMetadata)
async def get_inherited_metadata(
    project_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> InheritedMetadata:
    """Get merged metadata inherited from the project's ancestor chain."""
    try:
        await project_service.get_project(db, current_user.id, project_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Project not found")

    metadata = await project_service.get_inherited_metadata(db, project_id)
    return InheritedMetadata(**metadata)


@router.get("/{project_id}/export", response_model=ProjectExportResponse)
async def export_project(
    project_id: str,
    include_subproject_ids: Optional[str] = Query(
        None,
        description="Comma-separated subproject IDs to include. Omit to export everything.",
    ),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProjectExportResponse:
    """Export a complete project tree for ZIP packaging."""
    subproject_id_set: set[str] | None = None
    if include_subproject_ids:
        subproject_id_set = {
            s.strip() for s in include_subproject_ids.split(",") if s.strip()
        }

    try:
        return await export_service.build_project_export(
            db, current_user.id, project_id, include_subproject_ids=subproject_id_set
        )
    except ValueError:
        raise HTTPException(status_code=404, detail="Project not found")


@router.put("/{project_id}", response_model=ProjectResponse)
async def update_project(
    project_id: str,
    body: ProjectUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProjectResponse:
    """Update a project's metadata."""
    try:
        update_data = body.model_dump(exclude_none=True)
        project = await project_service.update_project(
            db, current_user.id, project_id, **update_data
        )
        cc = await project_service.get_children_count(db, project.id)
        resp = ProjectResponse.model_validate(project)
        resp.children_count = cc
        if project.cover_image:
            resp.cover_thumbnail = base64.b64encode(project.cover_image).decode("utf-8")
        else:
            thumb_stmt = (
                select(ProjectImage.thumbnail)
                .where(ProjectImage.project_id == project.id)
                .order_by(ProjectImage.uploaded_at.asc())
                .limit(1)
            )
            thumb_result = await db.execute(thumb_stmt)
            thumb_row = thumb_result.scalar_one_or_none()
            if thumb_row:
                resp.cover_thumbnail = base64.b64encode(thumb_row).decode("utf-8")
        return resp
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.delete("/{project_id}", response_model=DeleteSummary)
async def delete_project(
    project_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DeleteSummary:
    """Delete a project and all its descendants and images."""
    try:
        summary = await project_service.delete_project(
            db, current_user.id, project_id
        )
        return DeleteSummary(**summary)
    except ValueError:
        raise HTTPException(status_code=404, detail="Project not found")


@router.post("/{project_id}/thumbnail", response_model=ProjectResponse)
async def upload_project_thumbnail(
    project_id: str,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProjectResponse:
    """Upload a custom cover thumbnail for a project."""
    try:
        contents = await file.read()
        project = await project_service.upload_project_thumbnail(
            db,
            current_user.id,
            project_id,
            contents=contents,
            content_type=file.content_type or "",
        )
        cc = await project_service.get_children_count(db, project.id)
        resp = ProjectResponse.model_validate(project)
        resp.children_count = cc
        if project.cover_image:
            resp.cover_thumbnail = base64.b64encode(project.cover_image).decode("utf-8")
        return resp
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/{project_id}/apply-metadata", response_model=ApplyMetadataResponse)
async def apply_metadata_to_samples(
    project_id: str,
    body: ApplyMetadataRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ApplyMetadataResponse:
    """Apply project pH and/or temperature values to all its sample images."""
    try:
        count = await project_service.apply_metadata_to_samples(
            db,
            current_user.id,
            project_id,
            apply_ph=body.apply_ph,
            apply_temperature=body.apply_temperature,
            include_children=body.include_children,
        )
        return ApplyMetadataResponse(updated_count=count)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

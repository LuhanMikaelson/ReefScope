import json
import logging

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.models import User
from app.dependencies import get_current_user
from app.models.report import (
    ReportContent,
    ReportExistingCheck,
    ReportGenerateRequest,
    ReportListItem,
    ReportResponse,
)
from app.services import report_export, report_service

logger = logging.getLogger(__name__)
router = APIRouter(tags=["reports"])


@router.post(
    "/projects/{project_id}/reports/generate",
    response_model=ReportResponse,
)
async def generate_report(
    project_id: str,
    body: ReportGenerateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Generate and persist a report for a project."""
    try:
        if body.report_type == "subproject":
            report = await report_service.generate_subproject_report(
                db,
                current_user.id,
                project_id,
                date_range_start=body.date_range_start,
                date_range_end=body.date_range_end,
                video_ids=body.video_ids,
            )
        elif body.report_type == "project":
            report = await report_service.generate_project_report(
                db,
                current_user.id,
                project_id,
                date_range_start=body.date_range_start,
                date_range_end=body.date_range_end,
                included_subproject_ids=body.included_subproject_ids,
                video_ids=body.video_ids,
            )
        elif body.report_type == "image":
            if not body.image_ids:
                raise HTTPException(400, "image_ids required for image report type")
            report = await report_service.generate_image_selection_report(
                db,
                current_user.id,
                project_id,
                body.image_ids,
            )
        else:
            raise HTTPException(400, f"Invalid report type: {body.report_type}")
    except ValueError as e:
        raise HTTPException(400, str(e))

    return ReportResponse.model_validate(report)


@router.get(
    "/projects/{project_id}/reports/check",
    response_model=ReportExistingCheck,
)
async def check_existing_report(
    project_id: str,
    report_type: str = Query(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Check if a report of a given type already exists."""
    existing = await report_service.get_existing_report(
        db, project_id, current_user.id, report_type
    )
    if existing:
        return ReportExistingCheck(
            exists=True,
            report_id=existing.id,
            generated_at=existing.generated_at,
        )
    return ReportExistingCheck(exists=False)


@router.get(
    "/projects/{project_id}/reports",
    response_model=list[ReportListItem],
)
async def list_reports(
    project_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all reports for a project."""
    reports = await report_service.list_reports(db, project_id, current_user.id)
    return [ReportListItem.model_validate(r) for r in reports]


@router.get(
    "/reports/{report_id}",
    response_model=ReportResponse,
)
async def get_report(
    report_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get full report with content."""
    report = await report_service.get_report(db, report_id, current_user.id)
    if not report:
        raise HTTPException(404, "Report not found")
    return ReportResponse.model_validate(report)


@router.get("/reports/{report_id}/export/{format}")
async def export_report(
    report_id: str,
    format: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Export a report as PDF, CSV, or JSON file."""
    report = await report_service.get_report(db, report_id, current_user.id)
    if not report:
        raise HTTPException(404, "Report not found")

    content = ReportContent.model_validate_json(report.content)

    if format == "json":
        data = report_export.export_json(content)
        media_type = "application/json"
        ext = "json"
    elif format == "csv":
        data = report_export.export_csv(content)
        media_type = "text/csv"
        ext = "csv"
    elif format == "pdf":
        data = report_export.export_pdf(content)
        media_type = "application/pdf"
        ext = "pdf"
    else:
        raise HTTPException(400, f"Unsupported export format: {format}")

    filename = f"reefscope_report_{content.report_type}_{report_id[:8]}.{ext}"

    return StreamingResponse(
        iter([data]),
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
        },
    )


@router.get(
    "/projects/{project_id}/reports/image/{image_id}",
    response_model=dict,
)
async def get_image_report(
    project_id: str,
    image_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Generate an on-the-fly image report (not persisted)."""
    try:
        content = await report_service.generate_image_report(
            db, current_user.id, project_id, image_id
        )
    except ValueError as e:
        raise HTTPException(400, str(e))

    return content.model_dump()


@router.delete("/reports/{report_id}", status_code=204)
async def delete_report(
    report_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete a report."""
    await report_service.delete_report(db, report_id, current_user.id)

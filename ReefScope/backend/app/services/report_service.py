"""Report generation service.

Builds structured reports at image/subproject/project levels by aggregating
segmentation and health data into report sections.
"""

from __future__ import annotations

import json
import logging
import random
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Project, ProjectImage, ProjectVideo, Report, Segmentation
from app.models.health import ImageHealthScore
from app.models.report import ReportContent, ReportContentSection
from app.services import health_service, notification_service

logger = logging.getLogger(__name__)

SAMPLE_THRESHOLD = 1000
SAMPLE_SIZE = 200


# ── Report generation ──────────────────────────────────────────────────


async def generate_image_report(
    db: AsyncSession,
    user_id: str,
    project_id: str,
    image_id: str,
) -> ReportContent:
    """Generate an on-the-fly report for a single image (NOT persisted)."""
    from app.services import project_service

    project = await project_service.get_project(db, user_id, project_id)

    # Load segmentation
    stmt = select(Segmentation).where(
        Segmentation.image_id == image_id,
        Segmentation.user_id == user_id,
    )
    result = await db.execute(stmt)
    seg = result.scalar_one_or_none()
    if not seg:
        raise ValueError("No segmentation found for this image")

    coverage = json.loads(seg.coverage)
    weights = _parse_weights(project)
    health_enabled = project.health_scoring_enabled

    if health_enabled:
        health = health_service.assess_image_health(image_id, coverage, weights)
        sections = [
            _build_executive_summary_image(health),
            _build_coverage_section(coverage),
            _build_health_section_single(health),
            _build_alerts_section(health.alerts),
            _build_metadata_section(project, seg),
        ]
        summary = {
            "score": health.score,
            "grade": health.grade,
            "alert_count": len(health.alerts),
        }
    else:
        factors = health_service.extract_ecological_factors(coverage)
        alerts = health_service.check_alerts(factors)
        sections = [
            _build_coverage_section(coverage),
            _build_alerts_section(alerts),
            _build_metadata_section(project, seg),
        ]
        summary = {"alert_count": len(alerts)}

    return ReportContent(
        report_type="image",
        project_name=project.name,
        project_id=project_id,
        generated_at=datetime.now(timezone.utc).isoformat(),
        sections=sections,
        summary=summary,
        filters_applied={},
    )


async def generate_image_selection_report(
    db: AsyncSession,
    user_id: str,
    project_id: str,
    image_ids: list[str],
) -> Report:
    """Generate and persist a report for one or more selected images."""
    from app.services import project_service

    project = await project_service.get_project(db, user_id, project_id)
    weights = _parse_weights(project)

    segs = await _load_segmentations(db, image_ids, user_id)
    if not segs:
        raise ValueError("None of the selected images have been analyzed yet")

    health_enabled = project.health_scoring_enabled

    if len(segs) == 1:
        seg = segs[0]
        coverage = json.loads(seg.coverage)
        if health_enabled:
            health = health_service.assess_image_health(seg.image_id, coverage, weights)
            await notification_service.create_notifications(
                db, user_id, project_id, project.name, health.alerts
            )
            sections = [
                _build_executive_summary_image(health),
                _build_coverage_section(coverage),
                _build_health_section_single(health),
                _build_alerts_section(health.alerts),
                _build_metadata_section(project, seg),
            ]
            summary = {
                "score": health.score,
                "grade": health.grade,
                "alert_count": len(health.alerts),
                "image_count": len(image_ids),
                "analyzed_count": 1,
            }
        else:
            factors = health_service.extract_ecological_factors(coverage)
            alerts = health_service.check_alerts(factors)
            await notification_service.create_notifications(
                db, user_id, project_id, project.name, alerts
            )
            sections = [
                _build_coverage_section(coverage),
                _build_alerts_section(alerts),
                _build_metadata_section(project, seg),
            ]
            summary = {
                "image_count": len(image_ids),
                "analyzed_count": 1,
                "alert_count": len(alerts),
            }
        content = ReportContent(
            report_type="image",
            project_name=project.name,
            project_id=project_id,
            generated_at=datetime.now(timezone.utc).isoformat(),
            sections=sections,
            summary=summary,
            filters_applied={"image_ids": image_ids},
        )
    else:
        avg_coverage = _average_class_coverage(segs)
        image_scores = _compute_image_scores(segs, weights)
        if health_enabled:
            summary_health = health_service.assess_project_health(
                project_id, image_scores, len(image_ids), len(segs)
            )
            await notification_service.create_notifications(
                db, user_id, project_id, project.name, summary_health.alerts
            )
            sections = [
                _build_executive_summary_project(summary_health, "image"),
                _build_methodology_section(weights, False, len(image_ids), len(segs)),
                _build_coverage_section(avg_coverage),
                _build_health_section_aggregate(summary_health, weights),
                _build_alerts_section(summary_health.alerts),
                _build_representative_images(image_scores),
            ]
            summary = {
                "mean_score": summary_health.mean_score,
                "grade": summary_health.grade,
                "image_count": len(image_ids),
                "analyzed_count": len(segs),
                "alert_count": len(summary_health.alerts),
            }
        else:
            factors = health_service.extract_ecological_factors(avg_coverage)
            alerts = health_service.check_alerts(factors)
            await notification_service.create_notifications(
                db, user_id, project_id, project.name, alerts
            )
            sections = [
                _build_methodology_section(weights, False, len(image_ids), len(segs)),
                _build_coverage_section(avg_coverage),
                _build_alerts_section(alerts),
            ]
            summary = {
                "image_count": len(image_ids),
                "analyzed_count": len(segs),
                "alert_count": len(alerts),
            }
        content = ReportContent(
            report_type="image",
            project_name=project.name,
            project_id=project_id,
            generated_at=datetime.now(timezone.utc).isoformat(),
            sections=sections,
            summary=summary,
            filters_applied={"image_ids": image_ids},
        )

    tag = "Single Image" if len(segs) == 1 else f"{len(image_ids)} Selected Images"
    return await _persist_report(db, user_id, project_id, "image", content, {
        "image_ids": image_ids,
        "filters_summary": f"{len(segs)} of {len(image_ids)} image(s) analyzed",
        "tag": tag,
    }, always_new=True)


async def generate_subproject_report(
    db: AsyncSession,
    user_id: str,
    project_id: str,
    date_range_start: str | None = None,
    date_range_end: str | None = None,
    video_ids: list[str] | None = None,
) -> Report:
    """Generate and persist a subproject-level report."""
    from app.services import project_service

    project = await project_service.get_project(db, user_id, project_id)
    weights = _parse_weights(project)
    health_enabled = project.health_scoring_enabled

    # Load images
    images = await _load_project_images(db, project_id, user_id)
    images = _apply_date_filter(images, date_range_start, date_range_end)

    if not images:
        raise ValueError("No images match the specified filters")

    sampled, was_sampled = _sample_images(images)

    # Load segmentations for sampled images
    image_ids = [img.id for img in sampled]
    segs = await _load_segmentations(db, image_ids, user_id)

    # Compute health
    image_scores = _compute_image_scores(segs, weights)

    if not image_scores:
        raise ValueError("No analyzed images found matching filters")

    avg_coverage = _average_class_coverage(segs)

    if health_enabled:
        summary_health = health_service.assess_project_health(
            project_id, image_scores, len(images), len(segs)
        )
        await notification_service.create_notifications(
            db, user_id, project_id, project.name, summary_health.alerts
        )
        sections = [
            _build_executive_summary_project(summary_health, "subproject"),
            _build_methodology_section(weights, was_sampled, len(images), len(sampled)),
            _build_coverage_section(avg_coverage),
            _build_health_section_aggregate(summary_health, weights),
            _build_alerts_section(summary_health.alerts),
            _build_metadata_section_project(project),
            _build_representative_images(image_scores),
        ]
        report_summary = {
            "mean_score": summary_health.mean_score,
            "grade": summary_health.grade,
            "image_count": len(images),
            "analyzed_count": len(segs),
            "alert_count": len(summary_health.alerts),
        }
    else:
        factors = health_service.extract_ecological_factors(avg_coverage)
        alerts = health_service.check_alerts(factors)
        await notification_service.create_notifications(
            db, user_id, project_id, project.name, alerts
        )
        sections = [
            _build_methodology_section(weights, was_sampled, len(images), len(sampled)),
            _build_coverage_section(avg_coverage),
            _build_alerts_section(alerts),
            _build_metadata_section_project(project),
        ]
        report_summary = {
            "image_count": len(images),
            "analyzed_count": len(segs),
            "alert_count": len(alerts),
        }

    content = ReportContent(
        report_type="subproject",
        project_name=project.name,
        project_id=project_id,
        generated_at=datetime.now(timezone.utc).isoformat(),
        sections=sections,
        summary=report_summary,
        filters_applied={
            "date_range_start": date_range_start,
            "date_range_end": date_range_end,
        },
    )

    videos = await _load_videos(db, project_id, user_id, video_ids)
    if videos:
        content.sections.append(_build_videos_section(videos))

    return await _persist_report(db, user_id, project_id, "subproject", content, {
        "date_range_start": date_range_start,
        "date_range_end": date_range_end,
        "filters_summary": _build_filters_summary(date_range_start, date_range_end),
        "tag": f"Subproject: {project.name}",
    })


async def generate_project_report(
    db: AsyncSession,
    user_id: str,
    project_id: str,
    date_range_start: str | None = None,
    date_range_end: str | None = None,
    included_subproject_ids: list[str] | None = None,
    video_ids: list[str] | None = None,
) -> Report:
    """Generate and persist a project-level report aggregating subprojects."""
    from app.services import project_service

    project = await project_service.get_project(db, user_id, project_id)
    weights = _parse_weights(project)
    health_enabled = project.health_scoring_enabled

    # Load child subprojects
    children = await project_service.list_projects(db, user_id, project_id)
    if included_subproject_ids:
        children = [c for c in children if c.id in included_subproject_ids]

    # Collect all images across subprojects + current project
    all_images: list = []
    subproject_summaries: list[dict] = []

    # Images directly in this project
    direct_images = await _load_project_images(db, project_id, user_id)
    direct_images = _apply_date_filter(direct_images, date_range_start, date_range_end)
    all_images.extend(direct_images)

    # Images in child subprojects
    for child in children:
        child_images = await _load_project_images(db, child.id, user_id)
        child_images = _apply_date_filter(child_images, date_range_start, date_range_end)
        all_images.extend(child_images)

        if child_images:
            child_segs = await _load_segmentations(db, [img.id for img in child_images], user_id)
            child_scores = _compute_image_scores(child_segs, weights)
            if child_scores:
                if health_enabled:
                    child_health = health_service.assess_project_health(
                        child.id, child_scores, len(child_images), len(child_segs)
                    )
                    subproject_summaries.append({
                        "subproject_id": child.id,
                        "subproject_name": child.name,
                        "mean_score": child_health.mean_score,
                        "grade": child_health.grade,
                        "image_count": len(child_images),
                        "analyzed_count": len(child_segs),
                    })
                else:
                    subproject_summaries.append({
                        "subproject_id": child.id,
                        "subproject_name": child.name,
                        "image_count": len(child_images),
                        "analyzed_count": len(child_segs),
                    })

    if not all_images:
        raise ValueError("No images match the specified filters")

    sampled, was_sampled = _sample_images(all_images)
    image_ids = [img.id for img in sampled]
    segs = await _load_segmentations(db, image_ids, user_id)
    image_scores = _compute_image_scores(segs, weights)

    if not image_scores:
        raise ValueError("No analyzed images found matching filters")

    avg_coverage = _average_class_coverage(segs)

    if health_enabled:
        summary_health = health_service.assess_project_health(
            project_id, image_scores, len(all_images), len(segs)
        )
        await notification_service.create_notifications(
            db, user_id, project_id, project.name, summary_health.alerts
        )
        sections = [
            _build_executive_summary_project(summary_health, "project"),
            _build_methodology_section(weights, was_sampled, len(all_images), len(sampled)),
            _build_coverage_section(avg_coverage),
            _build_health_section_aggregate(summary_health, weights),
            _build_alerts_section(summary_health.alerts),
            _build_subproject_summaries_section(subproject_summaries),
            _build_metadata_section_project(project),
            _build_representative_images(image_scores),
        ]
        report_summary = {
            "mean_score": summary_health.mean_score,
            "grade": summary_health.grade,
            "image_count": len(all_images),
            "analyzed_count": len(segs),
            "subproject_count": len(subproject_summaries),
            "alert_count": len(summary_health.alerts),
        }
    else:
        factors = health_service.extract_ecological_factors(avg_coverage)
        alerts = health_service.check_alerts(factors)
        await notification_service.create_notifications(
            db, user_id, project_id, project.name, alerts
        )
        sections = [
            _build_methodology_section(weights, was_sampled, len(all_images), len(sampled)),
            _build_coverage_section(avg_coverage),
            _build_alerts_section(alerts),
            _build_subproject_summaries_section(subproject_summaries),
            _build_metadata_section_project(project),
        ]
        report_summary = {
            "image_count": len(all_images),
            "analyzed_count": len(segs),
            "subproject_count": len(subproject_summaries),
            "alert_count": len(alerts),
        }

    content = ReportContent(
        report_type="project",
        project_name=project.name,
        project_id=project_id,
        generated_at=datetime.now(timezone.utc).isoformat(),
        sections=sections,
        summary=report_summary,
        filters_applied={
            "date_range_start": date_range_start,
            "date_range_end": date_range_end,
            "included_subproject_ids": included_subproject_ids,
        },
    )

    videos = await _load_videos(db, project_id, user_id, video_ids)
    if videos:
        content.sections.append(_build_videos_section(videos))

    return await _persist_report(db, user_id, project_id, "project", content, {
        "date_range_start": date_range_start,
        "date_range_end": date_range_end,
        "included_subproject_ids": included_subproject_ids,
        "filters_summary": _build_filters_summary(date_range_start, date_range_end, included_subproject_ids),
        "tag": "All Images",
    })


# ── CRUD ───────────────────────────────────────────────────────────────


async def get_existing_report(
    db: AsyncSession, project_id: str, user_id: str, report_type: str
) -> Report | None:
    """Check if a report of a given type already exists for the project."""
    stmt = select(Report).where(
        Report.project_id == project_id,
        Report.user_id == user_id,
        Report.report_type == report_type,
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def get_report(db: AsyncSession, report_id: str, user_id: str) -> Report | None:
    """Get a single report by ID."""
    stmt = select(Report).where(
        Report.id == report_id,
        Report.user_id == user_id,
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def list_reports(
    db: AsyncSession, project_id: str, user_id: str
) -> list[Report]:
    """List all reports for a project."""
    stmt = (
        select(Report)
        .where(
            Report.project_id == project_id,
            Report.user_id == user_id,
        )
        .order_by(Report.generated_at.desc())
    )
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def delete_report(db: AsyncSession, report_id: str, user_id: str) -> None:
    """Delete a report by ID."""
    stmt = select(Report).where(
        Report.id == report_id,
        Report.user_id == user_id,
    )
    result = await db.execute(stmt)
    report = result.scalar_one_or_none()
    if report:
        await db.delete(report)
        await db.commit()
        logger.info("Deleted report %s", report_id)


# ── Internal helpers ───────────────────────────────────────────────────


async def _persist_report(
    db: AsyncSession,
    user_id: str,
    project_id: str,
    report_type: str,
    content: ReportContent,
    metadata: dict,
    always_new: bool = False,
) -> Report:
    """Persist or overwrite a report. Pass always_new=True to always insert a new row."""
    existing = None if always_new else await get_existing_report(db, project_id, user_id, report_type)
    content_json = content.model_dump_json()
    metadata_json = json.dumps(metadata)

    if existing:
        existing.content = content_json
        existing.metadata_json = metadata_json
        existing.generated_at = datetime.now(timezone.utc)
        await db.commit()
        await db.refresh(existing)
        logger.info("Updated %s report for project %s", report_type, project_id)
        return existing

    report = Report(
        project_id=project_id,
        user_id=user_id,
        report_type=report_type,
        content=content_json,
        metadata_json=metadata_json,
    )
    db.add(report)
    await db.commit()
    await db.refresh(report)
    logger.info("Created %s report %s for project %s", report_type, report.id, project_id)
    return report


async def _load_project_images(
    db: AsyncSession, project_id: str, user_id: str
) -> list:
    """Load all images for a project."""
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


async def _load_segmentations(
    db: AsyncSession, image_ids: list[str], user_id: str
) -> list[Segmentation]:
    """Load segmentations for a list of image IDs."""
    if not image_ids:
        return []
    stmt = select(Segmentation).where(
        Segmentation.image_id.in_(image_ids),
        Segmentation.user_id == user_id,
    )
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def _load_videos(
    db: AsyncSession,
    project_id: str,
    user_id: str,
    video_ids: list[str] | None = None,
) -> list[ProjectVideo]:
    """Load analyzed videos for a project, optionally filtered by ID."""
    stmt = select(ProjectVideo).where(
        ProjectVideo.project_id == project_id,
        ProjectVideo.user_id == user_id,
        ProjectVideo.status == "completed",
        ProjectVideo.aggregate_class_stats.is_not(None),
    )
    if video_ids:
        stmt = stmt.where(ProjectVideo.id.in_(video_ids))
    result = await db.execute(stmt)
    return list(result.scalars().all())


def _build_videos_section(videos: list[ProjectVideo]) -> ReportContentSection:
    return ReportContentSection(
        title="Video Analysis",
        section_type="videos",
        data=[
            {
                "id": v.id,
                "filename": v.filename,
                "duration_seconds": v.duration_seconds,
                "sampled_frame_count": v.sampled_frame_count,
                "aggregate_class_stats": json.loads(v.aggregate_class_stats)
                if isinstance(v.aggregate_class_stats, str)
                else v.aggregate_class_stats,
            }
            for v in videos
        ],
    )


def _apply_date_filter(
    images: list, start: str | None, end: str | None
) -> list:
    """Filter images by upload date range."""
    if not start and not end:
        return images
    filtered = []
    for img in images:
        uploaded = img.uploaded_at.strftime("%Y-%m-%d")
        if start and uploaded < start:
            continue
        if end and uploaded > end:
            continue
        filtered.append(img)
    return filtered


def _sample_images(images: list) -> tuple[list, bool]:
    """Sample images if above threshold. Returns (sampled_list, was_sampled)."""
    if len(images) <= SAMPLE_THRESHOLD:
        return images, False
    sampled = random.sample(images, SAMPLE_SIZE)
    return sampled, True


def _compute_image_scores(
    segs: list[Segmentation], weights: dict | None
) -> list[ImageHealthScore]:
    """Compute health scores from segmentations."""
    scores = []
    for seg in segs:
        try:
            coverage = json.loads(seg.coverage)
        except (json.JSONDecodeError, TypeError):
            continue
        score = health_service.assess_image_health(seg.image_id, coverage, weights)
        scores.append(score)
    return scores


def _parse_weights(project: Project) -> dict | None:
    """Parse project weights JSON."""
    if project.weights:
        try:
            return json.loads(project.weights)
        except (json.JSONDecodeError, TypeError):
            pass
    return None


def _build_filters_summary(
    start: str | None = None,
    end: str | None = None,
    subproject_ids: list[str] | None = None,
) -> str | None:
    """Build a human-readable filters summary."""
    parts = []
    if start or end:
        parts.append(f"Date: {start or '...'} to {end or '...'}")
    if subproject_ids:
        parts.append(f"{len(subproject_ids)} subproject(s) selected")
    return "; ".join(parts) if parts else None


# ── Section builders ───────────────────────────────────────────────────


def _build_executive_summary_image(health: ImageHealthScore) -> ReportContentSection:
    return ReportContentSection(
        title="Executive Summary",
        section_type="executive_summary",
        data={
            "score": health.score,
            "grade": health.grade,
            "alert_count": len(health.alerts),
            "description": (
                f"This image received a health score of {health.score}/100 "
                f"({health.grade}). {len(health.alerts)} alert(s) were raised."
            ),
        },
    )


def _build_executive_summary_project(
    summary, report_type: str
) -> ReportContentSection:
    return ReportContentSection(
        title="Executive Summary",
        section_type="executive_summary",
        data={
            "mean_score": summary.mean_score,
            "grade": summary.grade,
            "image_count": summary.image_count,
            "analyzed_count": summary.analyzed_count,
            "alert_count": len(summary.alerts),
            "score_distribution": summary.score_distribution,
            "description": (
                f"This {report_type} report analyzed {summary.analyzed_count} of "
                f"{summary.image_count} images. Mean health score: "
                f"{summary.mean_score}/100 ({summary.grade}). "
                f"{len(summary.alerts)} alert(s) raised."
            ),
        },
    )


def _build_methodology_section(
    weights: dict | None, was_sampled: bool, total: int, sampled: int
) -> ReportContentSection:
    return ReportContentSection(
        title="Methodology",
        section_type="methodology",
        data={
            "scoring_weights": weights or health_service.DEFAULT_WEIGHTS,
            "sampling": {
                "was_sampled": was_sampled,
                "total_images": total,
                "sampled_images": sampled,
                "threshold": SAMPLE_THRESHOLD,
            },
            "description": (
                f"Health scores computed using weighted ecological factors. "
                f"{'Random sampling applied: ' + str(sampled) + ' of ' + str(total) + ' images.' if was_sampled else 'All images included in analysis.'}"
            ),
        },
    )


def _average_class_coverage(segs) -> dict:
    """Compute per-class average coverage across segmentations."""
    totals: dict[str, float] = {}
    n = len(segs)
    for seg in segs:
        cov = json.loads(seg.coverage)
        for class_id, pct in cov.items():
            totals[str(class_id)] = totals.get(str(class_id), 0.0) + pct
    return {k: round(v / n, 2) for k, v in totals.items()}


def _build_coverage_section(coverage: dict) -> ReportContentSection:
    return ReportContentSection(
        title="Coverage Analysis",
        section_type="coverage",
        data={
            "coverage": coverage,
        },
    )


def _build_coverage_section_aggregate(
    image_scores: list[ImageHealthScore],
) -> ReportContentSection:
    """Aggregate coverage factors across images."""
    n = len(image_scores)
    if n == 0:
        return ReportContentSection(
            title="Coverage Analysis", section_type="coverage", data={"factors": {}}
        )

    agg = {
        "live_coral": round(sum(s.factors.live_coral for s in image_scores) / n, 2),
        "bleached_coral": round(sum(s.factors.bleached_coral for s in image_scores) / n, 2),
        "dead_coral": round(sum(s.factors.dead_coral for s in image_scores) / n, 2),
        "algae": round(sum(s.factors.algae for s in image_scores) / n, 2),
        "cot": round(sum(s.factors.cot for s in image_scores) / n, 2),
        "other_organisms": round(sum(s.factors.other_organisms for s in image_scores) / n, 2),
    }
    return ReportContentSection(
        title="Coverage Analysis",
        section_type="coverage",
        data={"factors": agg, "image_count": n},
    )


def _build_health_section_single(health: ImageHealthScore) -> ReportContentSection:
    return ReportContentSection(
        title="Health Assessment",
        section_type="health",
        data={
            "score": health.score,
            "grade": health.grade,
            "factors": health.factors.model_dump(),
        },
    )


def _build_health_section_aggregate(summary, weights: dict | None = None) -> ReportContentSection:
    sorted_scores = sorted(summary.image_scores, key=lambda s: s.score, reverse=True)
    best_id = sorted_scores[0].image_id if sorted_scores else None
    worst_id = sorted_scores[-1].image_id if sorted_scores else None

    return ReportContentSection(
        title="Health Assessment",
        section_type="health",
        data={
            "mean_score": summary.mean_score,
            "grade": summary.grade,
            "score_distribution": summary.score_distribution,
            "factors": summary.factors.model_dump(),
            "weights": weights or health_service.DEFAULT_WEIGHTS,
            "per_image_scores": [
                {
                    "image_id": s.image_id,
                    "score": s.score,
                    "grade": s.grade,
                    "factors": s.factors.model_dump(),
                    "condition": (
                        "best" if s.image_id == best_id
                        else "worst" if s.image_id == worst_id
                        else ""
                    ),
                }
                for s in summary.image_scores
            ],
        },
    )


def _build_alerts_section(alerts) -> ReportContentSection:
    return ReportContentSection(
        title="Alerts",
        section_type="alerts",
        data={
            "alerts": [
                {
                    "level": a.level,
                    "type": a.type,
                    "message": a.message,
                    "value": a.value,
                }
                for a in alerts
            ],
            "count": len(alerts),
        },
    )


def _build_metadata_section(project: Project, seg: Segmentation) -> ReportContentSection:
    return ReportContentSection(
        title="Metadata",
        section_type="metadata",
        data={
            "project_name": project.name,
            "inference_mode": seg.inference_mode,
            "processing_time_ms": seg.processing_time,
            "analyzed_at": seg.analyzed_at.isoformat() if seg.analyzed_at else None,
        },
    )


def _build_metadata_section_project(project: Project) -> ReportContentSection:
    location = None
    if project.location:
        try:
            location = json.loads(project.location)
        except (json.JSONDecodeError, TypeError):
            pass

    return ReportContentSection(
        title="Metadata",
        section_type="metadata",
        data={
            "project_name": project.name,
            "location": location,
            "ph": project.ph,
            "temperature": project.temperature,
            "date_range": json.loads(project.date_range) if project.date_range else None,
            "created_at": project.created_at.isoformat() if project.created_at else None,
        },
    )


def _build_subproject_summaries_section(summaries: list[dict]) -> ReportContentSection:
    return ReportContentSection(
        title="Subproject Summaries",
        section_type="subproject_summaries",
        data={
            "subprojects": summaries,
            "count": len(summaries),
        },
    )


def _build_representative_images(
    image_scores: list[ImageHealthScore],
) -> ReportContentSection:
    """Best and worst images by score (up to 5 each, never overlapping)."""
    sorted_scores = sorted(image_scores, key=lambda s: s.score)
    n = max(1, min(5, len(image_scores) // 2))
    worst = [
        {"image_id": s.image_id, "score": s.score, "grade": s.grade}
        for s in sorted_scores[:n]
    ]
    best = [
        {"image_id": s.image_id, "score": s.score, "grade": s.grade}
        for s in reversed(sorted_scores[-n:])
    ]
    return ReportContentSection(
        title="Representative Images",
        section_type="images",
        data={"best": best, "worst": worst},
    )

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone

from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Project, ProjectImage

logger = logging.getLogger(__name__)

MAX_NESTING_DEPTH = 5


async def create_project(
    db: AsyncSession, user_id: str, name: str, parent_id: str | None = None, **kwargs: object
) -> Project:
    """
    Create a new project or subproject for a user.

    This function initializes a new Project record in the database. If a parent_id
    is provided, it verifies that the parent exists, belongs to the user, and does
    not exceed the maximum nesting depth limit.

    Args:
        db (AsyncSession): The asynchronous database session.
        user_id (str): The ID of the user creating the project.
        name (str): The name of the project.
        parent_id (str | None, optional): The ID of the parent project. Defaults to None.
        **kwargs (object): Additional optional fields (e.g., description, location, ph, temperature).

    Returns:
        Project: The newly created project instance.

    Raises:
        ValueError: If the maximum nesting depth is exceeded or parent project is not found.
    """
    if parent_id:
        parent = await _get_owned_project(db, user_id, parent_id)
        depth = await get_nesting_depth(db, parent_id)
        if depth >= MAX_NESTING_DEPTH:
            raise ValueError(
                f"Maximum nesting depth of {MAX_NESTING_DEPTH} exceeded"
            )

    project = Project(
        user_id=user_id,
        parent_id=parent_id,
        name=name,
        description=kwargs.get("description"),
        location=_to_json(kwargs.get("location")),
        ph=kwargs.get("ph"),
        temperature=kwargs.get("temperature"),
        date_range=_to_json(kwargs.get("date_range")),
        health_scoring_enabled=kwargs.get("health_scoring_enabled", False),
        weights=_to_json(kwargs.get("weights")),
    )
    db.add(project)
    await db.commit()
    await db.refresh(project)
    logger.info("Created project %s for user %s", project.id, user_id)
    return project


async def list_projects(
    db: AsyncSession, user_id: str, parent_id: str | None = None
) -> list[Project]:
    """
    Retrieve a list of projects for a specific user.

    Args:
        db (AsyncSession): The asynchronous database session.
        user_id (str): The ID of the user owning the projects.
        parent_id (str | None, optional): The ID of the parent project to fetch children for. 
            If None, fetches top-level projects. Defaults to None.

    Returns:
        list[Project]: A list of projects matching the criteria, ordered by creation date (descending).
    """
    stmt = select(Project).where(
        Project.user_id == user_id,
        Project.parent_id == parent_id,
    ).order_by(Project.created_at.desc())
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def get_project(db: AsyncSession, user_id: str, project_id: str) -> Project:
    """
    Retrieve a single project by its ID, ensuring it belongs to the user.

    Args:
        db (AsyncSession): The asynchronous database session.
        user_id (str): The ID of the user requesting the project.
        project_id (str): The ID of the project to retrieve.

    Returns:
        Project: The requested project instance.

    Raises:
        ValueError: If the project is not found or doesn't belong to the user.
    """
    return await _get_owned_project(db, user_id, project_id)


async def get_children_count(db: AsyncSession, project_id: str) -> int:
    """
    Count the number of direct child subprojects for a given project.

    Args:
        db (AsyncSession): The asynchronous database session.
        project_id (str): The ID of the parent project.

    Returns:
        int: The number of direct children.
    """
    stmt = select(func.count()).select_from(Project).where(
        Project.parent_id == project_id
    )
    result = await db.execute(stmt)
    return result.scalar_one()


async def get_ancestors(db: AsyncSession, project_id: str) -> list[dict]:
    """
    Traverse up the parent chain to build a breadcrumb trail of ancestors.

    Args:
        db (AsyncSession): The asynchronous database session.
        project_id (str): The ID of the project to start from.

    Returns:
        list[dict]: A list of dictionaries representing the ancestors, ordered from root to the given project.
            Each dictionary contains 'id', 'name', and 'parent_id'.
    """
    ancestors: list[dict] = []
    current_id: str | None = project_id

    while current_id:
        stmt = select(Project).where(Project.id == current_id)
        result = await db.execute(stmt)
        project = result.scalar_one_or_none()
        if not project:
            break
        ancestors.append({
            "id": project.id,
            "name": project.name,
            "parent_id": project.parent_id,
        })
        current_id = project.parent_id

    ancestors.reverse()
    return ancestors


async def update_project(
    db: AsyncSession, user_id: str, project_id: str, **kwargs: object
) -> Project:
    """
    Update a project's metadata fields. 
    Only non-None fields provided in kwargs are applied to the project.

    Args:
        db (AsyncSession): The asynchronous database session.
        user_id (str): The ID of the user updating the project.
        project_id (str): The ID of the project to update.
        **kwargs (object): The fields to update (e.g., name, ph, location).

    Returns:
        Project: The updated project instance.

    Raises:
        ValueError: If the project is not found or ownership verification fails.
    """
    project = await _get_owned_project(db, user_id, project_id)

    for field in ("name", "description", "ph", "temperature", "health_scoring_enabled"):
        if field in kwargs and kwargs[field] is not None:
            setattr(project, field, kwargs[field])

    for json_field in ("location", "date_range", "weights"):
        if json_field in kwargs and kwargs[json_field] is not None:
            setattr(project, json_field, _to_json(kwargs[json_field]))

    project.updated_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(project)
    return project


async def delete_project(
    db: AsyncSession, user_id: str, project_id: str
) -> dict:
    """
    Recursively delete a project, its subprojects, and all associated images.

    Args:
        db (AsyncSession): The asynchronous database session.
        user_id (str): The ID of the user requesting deletion.
        project_id (str): The ID of the project to delete.

    Returns:
        dict: A dictionary containing the counts of deleted projects and images.

    Raises:
        ValueError: If the project is not found or ownership verification fails.
    """
    project = await _get_owned_project(db, user_id, project_id)

    all_ids = await _collect_descendant_ids(db, project_id)
    all_ids.append(project_id)

    # Count images that will be deleted
    img_stmt = select(func.count()).select_from(ProjectImage).where(
        ProjectImage.project_id.in_(all_ids)
    )
    img_result = await db.execute(img_stmt)
    deleted_images = img_result.scalar_one()

    # Delete images first (cascade should handle this but be explicit)
    await db.execute(
        delete(ProjectImage).where(ProjectImage.project_id.in_(all_ids))
    )

    # Delete projects bottom-up (children first to avoid FK issues)
    # Since parent_id FK is SET NULL, we can delete in any order,
    # but let's be explicit and delete from leaves up
    for pid in reversed(all_ids):
        await db.execute(delete(Project).where(Project.id == pid))

    await db.commit()
    logger.info(
        "Deleted project %s and %d descendants (%d images)",
        project_id, len(all_ids) - 1, deleted_images,
    )
    return {"deleted_projects": len(all_ids), "deleted_images": deleted_images}


async def get_nesting_depth(db: AsyncSession, project_id: str) -> int:
    """
    Calculate the nesting depth of a project in the hierarchy.

    Args:
        db (AsyncSession): The asynchronous database session.
        project_id (str): The ID of the project.

    Returns:
        int: The depth level of the project, where a root project has a depth of 1.
    """
    depth = 0
    current_id: str | None = project_id

    while current_id:
        depth += 1
        stmt = select(Project.parent_id).where(Project.id == current_id)
        result = await db.execute(stmt)
        row = result.one_or_none()
        if not row:
            break
        current_id = row[0]

    return depth


async def get_inherited_metadata(db: AsyncSession, project_id: str) -> dict:
    """
    Walk up the ancestor chain and merge metadata using waterfall inheritance.

    The deepest (most specific) non-null value for each metadata field overrides
    values inherited from higher up the hierarchy.

    Args:
        db (AsyncSession): The asynchronous database session.
        project_id (str): The ID of the target project.

    Returns:
        dict: A dictionary containing the merged metadata ('location', 'ph', 
            'temperature', 'date_range').
    """
    metadata: dict = {
        "location": None,
        "ph": None,
        "temperature": None,
        "date_range": None,
    }

    ancestors = await get_ancestors(db, project_id)
    if not ancestors:
        return metadata

    # Fetch all ancestor projects in a single query to avoid N+1 issue
    ancestor_ids = [a["id"] for a in ancestors]
    stmt = select(Project).where(Project.id.in_(ancestor_ids))
    result = await db.execute(stmt)
    projects_by_id = {p.id: p for p in result.scalars().all()}

    # Walk from root to current (ancestors are already root-first)
    for ancestor in ancestors:
        project = projects_by_id.get(ancestor["id"])
        if not project:
            continue

        if project.location:
            try:
                metadata["location"] = json.loads(project.location)
            except (json.JSONDecodeError, TypeError):
                pass
        if project.ph is not None:
            metadata["ph"] = project.ph
        if project.temperature is not None:
            metadata["temperature"] = project.temperature
        if project.date_range:
            try:
                metadata["date_range"] = json.loads(project.date_range)
            except (json.JSONDecodeError, TypeError):
                pass

    return metadata


async def _get_owned_project(
    db: AsyncSession, user_id: str, project_id: str
) -> Project:
    """
    Fetch a project from the database and verify ownership.

    Args:
        db (AsyncSession): The asynchronous database session.
        user_id (str): The ID of the user who should own the project.
        project_id (str): The ID of the project to fetch.

    Returns:
        Project: The requested project instance.

    Raises:
        ValueError: If the project does not exist or does not belong to the user.
    """
    stmt = select(Project).where(
        Project.id == project_id,
        Project.user_id == user_id,
    )
    result = await db.execute(stmt)
    project = result.scalar_one_or_none()
    if not project:
        raise ValueError("Project not found")
    return project


async def _collect_descendant_ids(
    db: AsyncSession, project_id: str
) -> list[str]:
    """
    Recursively collect all descendant project IDs for a given project.

    Args:
        db (AsyncSession): The asynchronous database session.
        project_id (str): The ID of the parent project.

    Returns:
        list[str]: A list of all descendant project IDs.
    """
    descendants: list[str] = []
    stmt = select(Project.id).where(Project.parent_id == project_id)
    result = await db.execute(stmt)
    child_ids = [row[0] for row in result.all()]

    for cid in child_ids:
        descendants.append(cid)
        descendants.extend(await _collect_descendant_ids(db, cid))

    return descendants


async def upload_project_thumbnail(
    db: AsyncSession, user_id: str, project_id: str, contents: bytes, content_type: str
) -> Project:
    """
    Upload and resize a project cover thumbnail.

    The uploaded image is converted to a JPEG and resized to fit within a
    400x300 bounding box while maintaining aspect ratio using the Lanczos resampling filter.
    The resulting image is stored in the database.

    Args:
        db (AsyncSession): The asynchronous database session.
        user_id (str): The ID of the user owning the project.
        project_id (str): The ID of the project.
        contents (bytes): The raw image file contents.
        content_type (str): The MIME type of the uploaded file.

    Returns:
        Project: The updated project instance containing the new cover image.

    Raises:
        ValueError: If the file type is not supported, exceeds the size limit (10MB),
            or if the project is not found/owned by the user.
    """
    import io
    from PIL import Image

    if content_type not in ("image/jpeg", "image/png"):
        raise ValueError("Only JPEG and PNG images are allowed")

    if len(contents) > 10 * 1024 * 1024:
        raise ValueError("Thumbnail must be under 10 MB")

    project = await _get_owned_project(db, user_id, project_id)

    img = Image.open(io.BytesIO(contents))
    img = img.convert("RGB")
    img.thumbnail((400, 300), Image.LANCZOS)

    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    project.cover_image = buf.getvalue()
    project.updated_at = datetime.now(timezone.utc)

    await db.commit()
    await db.refresh(project)
    logger.info("Thumbnail uploaded for project %s", project_id)
    return project


async def apply_metadata_to_samples(
    db: AsyncSession,
    user_id: str,
    project_id: str,
    apply_ph: bool = False,
    apply_temperature: bool = False,
    include_children: bool = False,
) -> int:
    """
    Apply project pH and temperature metadata to all images within the project.

    If include_children is True, it recursively applies the inherited metadata
    (waterfall inheritance) to all subproject images as well.

    Args:
        db (AsyncSession): The asynchronous database session.
        user_id (str): The ID of the user owning the project.
        project_id (str): The ID of the target project.
        apply_ph (bool, optional): Whether to apply the pH value. Defaults to False.
        apply_temperature (bool, optional): Whether to apply the temperature value. Defaults to False.
        include_children (bool, optional): Whether to include subprojects. Defaults to False.

    Returns:
        int: The total number of updated images.

    Raises:
        ValueError: If the project is not found or ownership verification fails.
    """
    total_updated = 0

    # Apply to current project's images
    project = await _get_owned_project(db, user_id, project_id)
    updates: dict = {}
    if apply_ph and project.ph is not None:
        updates["ph"] = project.ph
    if apply_temperature and project.temperature is not None:
        updates["temperature"] = project.temperature

    if updates:
        stmt = (
            update(ProjectImage)
            .where(ProjectImage.project_id == project_id)
            .values(**updates)
        )
        result = await db.execute(stmt)
        total_updated += result.rowcount

    # Recursively apply to children
    if include_children:
        child_ids = await _collect_descendant_ids(db, project_id)
        for cid in child_ids:
            inherited = await get_inherited_metadata(db, cid)
            child_updates: dict = {}
            if apply_ph and inherited.get("ph") is not None:
                child_updates["ph"] = inherited["ph"]
            if apply_temperature and inherited.get("temperature") is not None:
                child_updates["temperature"] = inherited["temperature"]

            if child_updates:
                stmt = (
                    update(ProjectImage)
                    .where(ProjectImage.project_id == cid)
                    .values(**child_updates)
                )
                result = await db.execute(stmt)
                total_updated += result.rowcount

    await db.commit()
    logger.info(
        "Applied metadata to %d samples for project %s (include_children=%s)",
        total_updated, project_id, include_children,
    )
    return total_updated


def _to_json(value: object) -> str | None:
    """
    Convert a Python dictionary or list to a JSON string for database storage.

    Args:
        value (object): The value to convert.

    Returns:
        str | None: The JSON string representation, or None if the input is None.
    """
    if value is None:
        return None
    if isinstance(value, str):
        return value
    return json.dumps(value)

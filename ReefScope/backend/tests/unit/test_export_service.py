"""Unit tests for the export service (build_project_export)."""

import json

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Project, ProjectImage, Report, Segmentation, User
from app.services import auth_service, export_service


# ── Helpers ──────────────────────────────────────────────────────────────

def _fake_image_blob() -> bytes:
    """Minimal 1x1 PNG for test images."""
    import base64
    # 1x1 red pixel PNG
    return base64.b64decode(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4"
        "nGP4z8BQDwAEgAF/pooBPQAAAABJRU5ErkJggg=="
    )


async def _seed_user(db: AsyncSession) -> User:
    user = User(
        username="exportuser",
        email="export@test.com",
        password_hash=auth_service._hash_password("pass123"),
        security_question="pet?",
        security_answer_hash=auth_service._hash_password("dog"),
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


async def _seed_project(
    db: AsyncSession, user: User, *, name: str = "Root Reef", parent_id: str | None = None
) -> Project:
    project = Project(
        user_id=user.id,
        name=name,
        parent_id=parent_id,
        location=json.dumps({"type": "Point", "coordinates": [145.77, -16.92]}),
        ph=8.1,
        temperature=26.5,
        health_scoring_enabled=True,
        image_count=0,
    )
    db.add(project)
    await db.commit()
    await db.refresh(project)
    return project


async def _seed_image(db: AsyncSession, project: Project, user: User) -> ProjectImage:
    blob = _fake_image_blob()
    image = ProjectImage(
        project_id=project.id,
        user_id=user.id,
        filename="reef_photo.png",
        blob=blob,
        thumbnail=blob,
        size=len(blob),
        dimensions=json.dumps({"width": 1, "height": 1}),
    )
    db.add(image)
    # Bump project image_count
    project.image_count += 1
    await db.commit()
    await db.refresh(image)
    await db.refresh(project)
    return image


async def _seed_segmentation(
    db: AsyncSession, image: ProjectImage, user: User
) -> Segmentation:
    seg = Segmentation(
        image_id=image.id,
        user_id=user.id,
        compressed_mask="mock_rle_data",
        coverage=json.dumps({"0": 30.0, "1": 20.0, "5": 10.0}),
        class_distribution=json.dumps([
            {"class_id": 0, "percentage": 30.0},
            {"class_id": 1, "percentage": 20.0},
            {"class_id": 5, "percentage": 10.0},
        ]),
        inference_mode="local",
        processing_time=1500,
    )
    db.add(seg)
    await db.commit()
    await db.refresh(seg)
    return seg


async def _seed_report(
    db: AsyncSession, project: Project, user: User
) -> Report:
    report = Report(
        project_id=project.id,
        user_id=user.id,
        report_type="project",
        content=json.dumps({"health_score": 72.5, "grade": "good"}),
        format="json",
    )
    db.add(report)
    await db.commit()
    await db.refresh(report)
    return report


# ── Tests ────────────────────────────────────────────────────────────────


class TestBuildProjectExportBasic:
    """Test 1: Single project with images → correct ExportProjectNode structure."""

    async def test_build_project_export_basic(self, test_db: AsyncSession, test_session_factory):
        """A single project with 1 image + segmentation + report produces correct export."""
        # Use a fresh session for the export call (mimics a separate request)
        user = await _seed_user(test_db)
        project = await _seed_project(test_db, user)
        image = await _seed_image(test_db, project, user)
        await _seed_segmentation(test_db, image, user)
        await _seed_report(test_db, project, user)

        # Call export with a separate session (like a real request)
        async with test_session_factory() as export_db:
            result = await export_service.build_project_export(
                export_db, user.id, project.id
            )

        # Verify top-level structure
        assert result.version == "1.0"
        assert result.app == "ReefScope"
        assert result.exported_at is not None

        # Verify root node
        root = result.root
        assert root.id == project.id
        assert root.name == "Root Reef"
        assert root.parent_id is None
        assert root.ph == 8.1
        assert root.temperature == 26.5
        assert root.health_scoring_enabled is True
        assert root.location is not None
        assert root.location["type"] == "Point"

        # Verify images
        assert len(root.images) == 1
        assert root.images[0].filename == "reef_photo.png"
        assert root.images[0].image_base64  # non-empty base64 string
        assert root.images[0].size > 0
        assert root.images[0].dimensions == {"width": 1, "height": 1}

        # Verify segmentations
        assert len(root.segmentations) == 1
        assert root.segmentations[0].image_id == image.id
        assert root.segmentations[0].inference_mode == "local"
        assert root.segmentations[0].processing_time == 1500
        assert "0" in root.segmentations[0].coverage

        # Verify reports
        assert len(root.reports) == 1
        assert root.reports[0].report_type == "project"
        assert root.reports[0].content["health_score"] == 72.5

        # No children
        assert root.children == []


class TestBuildProjectExportWithChildren:
    """Test 2: Parent with subprojects → recursive tree."""

    async def test_build_project_export_with_children(self, test_db: AsyncSession, test_session_factory):
        """Export of parent project includes child sub-projects recursively."""
        user = await _seed_user(test_db)
        parent = await _seed_project(test_db, user, name="Parent Reef")
        child = await _seed_project(test_db, user, name="Child Site A", parent_id=parent.id)
        grandchild = await _seed_project(test_db, user, name="Grandchild Zone", parent_id=child.id)

        # Add an image to the child
        child_image = await _seed_image(test_db, child, user)

        async with test_session_factory() as export_db:
            result = await export_service.build_project_export(
                export_db, user.id, parent.id
            )

        root = result.root
        assert root.name == "Parent Reef"
        assert root.images == []
        assert root.children != []

        # Child level
        assert len(root.children) == 1
        child_node = root.children[0]
        assert child_node.name == "Child Site A"
        assert child_node.parent_id == parent.id
        assert len(child_node.images) == 1
        assert child_node.images[0].filename == "reef_photo.png"

        # Grandchild level
        assert len(child_node.children) == 1
        gc_node = child_node.children[0]
        assert gc_node.name == "Grandchild Zone"
        assert gc_node.parent_id == child.id
        assert gc_node.images == []
        assert gc_node.children == []


class TestBuildProjectExportNotOwner:
    """Test 3: Other user's project → ValueError."""

    async def test_build_project_export_not_owner(self, test_db: AsyncSession, test_session_factory):
        """Attempting to export another user's project raises ValueError."""
        user = await _seed_user(test_db)
        project = await _seed_project(test_db, user)

        other_user_id = "nonexistent-user-id-12345"

        async with test_session_factory() as export_db:
            with pytest.raises(ValueError, match="Project not found"):
                await export_service.build_project_export(
                    export_db, other_user_id, project.id
                )

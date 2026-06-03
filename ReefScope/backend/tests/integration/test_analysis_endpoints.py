"""Integration tests for analysis/health API endpoints."""

import io
import json

import pytest
from PIL import Image

from app.db.models import ProjectImage, Segmentation


def _create_test_image_bytes() -> bytes:
    img = Image.new("RGB", (100, 100), color=(0, 128, 255))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


@pytest.fixture
async def seeded_project(test_db, test_user, test_project):
    """Project with an image and segmentation pre-seeded."""
    from app.services.image_service import generate_thumbnail

    img_bytes = _create_test_image_bytes()
    thumb = generate_thumbnail(img_bytes)

    image = ProjectImage(
        project_id=test_project.id,
        user_id=test_user.id,
        filename="test_reef.jpg",
        blob=img_bytes,
        thumbnail=thumb,
        size=len(img_bytes),
        dimensions=json.dumps({"width": 100, "height": 100}),
    )
    test_db.add(image)
    await test_db.commit()
    await test_db.refresh(image)

    # Create a segmentation with realistic coverage
    coverage = {
        "6": 25.0,   # live_coral (other coral alive)
        "22": 10.0,  # live_coral (branching alive)
        "4": 8.0,    # bleached_coral (below alert threshold)
        "3": 5.0,    # dead_coral
        "10": 3.0,   # algae
        "5": 49.0,   # sand (not in any factor)
    }
    seg = Segmentation(
        image_id=image.id,
        user_id=test_user.id,
        compressed_mask="dummy_base64",
        coverage=json.dumps(coverage),
        class_distribution=json.dumps([]),
        inference_mode="local",
        processing_time=1500,
    )
    test_db.add(seg)
    await test_db.commit()
    await test_db.refresh(seg)

    test_project.image_count = 1
    await test_db.commit()
    await test_db.refresh(test_project)

    return test_project, image, seg


class TestProjectHealth:
    async def test_get_project_health_no_segmentations(
        self, client, auth_headers, test_project
    ):
        resp = await client.get(
            f"/api/projects/{test_project.id}/health",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["analyzed_count"] == 0
        assert data["mean_score"] == 0.0

    async def test_get_project_health_with_data(
        self, client, auth_headers, seeded_project
    ):
        project, image, seg = seeded_project
        resp = await client.get(
            f"/api/projects/{project.id}/health",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["analyzed_count"] == 1
        assert data["mean_score"] > 0
        assert data["grade"] in ("good", "moderate", "poor")
        assert len(data["image_scores"]) == 1

    async def test_get_project_health_custom_weights(
        self, client, auth_headers, seeded_project
    ):
        project, image, seg = seeded_project

        # Set custom weights on the project
        await client.put(
            f"/api/projects/{project.id}",
            json={"weights": {
                "live_coral": 2.0,
                "bleached_coral": -0.5,
                "dead_coral": -0.3,
                "algae": -0.2,
                "cot": -1.0,
                "other_organisms": 0.1,
            }},
            headers=auth_headers,
        )

        resp = await client.get(
            f"/api/projects/{project.id}/health",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        # Score should be different from default weights
        assert resp.json()["mean_score"] > 0


class TestImageHealth:
    async def test_get_image_health(
        self, client, auth_headers, seeded_project
    ):
        project, image, seg = seeded_project
        resp = await client.get(
            f"/api/projects/{project.id}/health/{image.id}",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["image_id"] == image.id
        assert 0 <= data["score"] <= 100
        assert data["grade"] in ("good", "moderate", "poor")
        assert "factors" in data

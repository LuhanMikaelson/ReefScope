"""Integration tests for report API endpoints."""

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
async def project_with_segmentation(test_db, test_user, test_project):
    """Project with an image and segmentation for report generation."""
    from app.services.image_service import generate_thumbnail

    img_bytes = _create_test_image_bytes()
    thumb = generate_thumbnail(img_bytes)

    image = ProjectImage(
        project_id=test_project.id,
        user_id=test_user.id,
        filename="report_reef.jpg",
        blob=img_bytes,
        thumbnail=thumb,
        size=len(img_bytes),
        dimensions=json.dumps({"width": 100, "height": 100}),
    )
    test_db.add(image)
    await test_db.commit()
    await test_db.refresh(image)

    coverage = {
        "6": 30.0,
        "22": 10.0,
        "4": 5.0,
        "3": 3.0,
        "10": 2.0,
    }
    seg = Segmentation(
        image_id=image.id,
        user_id=test_user.id,
        compressed_mask="dummy_base64",
        coverage=json.dumps(coverage),
        class_distribution=json.dumps([]),
        inference_mode="local",
        processing_time=2000,
    )
    test_db.add(seg)
    await test_db.commit()
    await test_db.refresh(seg)

    test_project.image_count = 1
    await test_db.commit()
    await test_db.refresh(test_project)

    return test_project, image, seg


class TestGenerateReport:
    async def test_generate_project_report(
        self, client, auth_headers, project_with_segmentation
    ):
        project, image, seg = project_with_segmentation
        resp = await client.post(
            f"/api/projects/{project.id}/reports/generate",
            json={"report_type": "subproject"},
            headers=auth_headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["report_type"] == "subproject"
        assert data["project_id"] == project.id
        assert "content" in data
        assert "sections" in data["content"]


class TestListReports:
    async def test_list_reports(
        self, client, auth_headers, project_with_segmentation
    ):
        project, image, seg = project_with_segmentation

        # Generate a report first
        await client.post(
            f"/api/projects/{project.id}/reports/generate",
            json={"report_type": "subproject"},
            headers=auth_headers,
        )

        resp = await client.get(
            f"/api/projects/{project.id}/reports",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert len(data) >= 1


class TestGetReport:
    async def test_get_report(
        self, client, auth_headers, project_with_segmentation
    ):
        project, image, seg = project_with_segmentation

        # Generate
        gen = await client.post(
            f"/api/projects/{project.id}/reports/generate",
            json={"report_type": "subproject"},
            headers=auth_headers,
        )
        report_id = gen.json()["id"]

        resp = await client.get(
            f"/api/reports/{report_id}",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        assert resp.json()["id"] == report_id


class TestExportReport:
    @pytest.fixture
    async def report_id(self, client, auth_headers, project_with_segmentation):
        project, image, seg = project_with_segmentation
        gen = await client.post(
            f"/api/projects/{project.id}/reports/generate",
            json={"report_type": "subproject"},
            headers=auth_headers,
        )
        return gen.json()["id"]

    async def test_export_report_json(self, client, auth_headers, report_id):
        resp = await client.get(
            f"/api/reports/{report_id}/export/json",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        # Should be valid JSON
        json.loads(resp.content)

    async def test_export_report_csv(self, client, auth_headers, report_id):
        resp = await client.get(
            f"/api/reports/{report_id}/export/csv",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        assert len(resp.content) > 0

    async def test_export_report_pdf(self, client, auth_headers, report_id):
        resp = await client.get(
            f"/api/reports/{report_id}/export/pdf",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        assert resp.content[:5] == b"%PDF-"


class TestCheckExistingReport:
    async def test_check_existing_report(
        self, client, auth_headers, project_with_segmentation
    ):
        project, image, seg = project_with_segmentation

        # Generate
        await client.post(
            f"/api/projects/{project.id}/reports/generate",
            json={"report_type": "subproject"},
            headers=auth_headers,
        )

        resp = await client.get(
            f"/api/projects/{project.id}/reports/check",
            params={"report_type": "subproject"},
            headers=auth_headers,
        )
        assert resp.status_code == 200
        assert resp.json()["exists"] is True


class TestDeleteReport:
    async def test_delete_report(
        self, client, auth_headers, project_with_segmentation
    ):
        project, image, seg = project_with_segmentation

        gen = await client.post(
            f"/api/projects/{project.id}/reports/generate",
            json={"report_type": "subproject"},
            headers=auth_headers,
        )
        report_id = gen.json()["id"]

        resp = await client.delete(
            f"/api/reports/{report_id}",
            headers=auth_headers,
        )
        assert resp.status_code == 204


class TestImageReport:
    async def test_image_report_on_the_fly(
        self, client, auth_headers, project_with_segmentation
    ):
        project, image, seg = project_with_segmentation
        resp = await client.get(
            f"/api/projects/{project.id}/reports/image/{image.id}",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["report_type"] == "image"
        assert "sections" in data

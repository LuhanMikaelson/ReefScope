"""Integration tests for image API endpoints."""

import io

import pytest
from PIL import Image


def _create_test_image(width=100, height=100, fmt="JPEG") -> bytes:
    """Create a minimal test image in memory."""
    img = Image.new("RGB", (width, height), color=(0, 128, 255))
    buf = io.BytesIO()
    img.save(buf, format=fmt)
    return buf.getvalue()


class TestUploadImage:
    async def test_upload_image(self, client, auth_headers, test_project):
        img_bytes = _create_test_image()
        resp = await client.post(
            f"/api/projects/{test_project.id}/images",
            files=[("files", ("reef.jpg", img_bytes, "image/jpeg"))],
            headers=auth_headers,
        )
        assert resp.status_code == 201
        data = resp.json()
        assert len(data) == 1
        assert data[0]["filename"] == "reef.jpg"
        assert data[0]["project_id"] == test_project.id

    async def test_upload_multiple_images(self, client, auth_headers, test_project):
        files = [
            ("files", (f"img{i}.jpg", _create_test_image(), "image/jpeg"))
            for i in range(3)
        ]
        resp = await client.post(
            f"/api/projects/{test_project.id}/images",
            files=files,
            headers=auth_headers,
        )
        assert resp.status_code == 201
        assert len(resp.json()) == 3


class TestListImages:
    async def test_list_images(self, client, auth_headers, test_project):
        # Upload one first
        await client.post(
            f"/api/projects/{test_project.id}/images",
            files=[("files", ("test.jpg", _create_test_image(), "image/jpeg"))],
            headers=auth_headers,
        )

        resp = await client.get(
            f"/api/projects/{test_project.id}/images",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["total"] >= 1
        assert "thumbnail_base64" in data["images"][0]


class TestGetImage:
    async def test_get_image(self, client, auth_headers, test_project):
        # Upload
        upload = await client.post(
            f"/api/projects/{test_project.id}/images",
            files=[("files", ("detail.jpg", _create_test_image(), "image/jpeg"))],
            headers=auth_headers,
        )
        image_id = upload.json()[0]["id"]

        resp = await client.get(
            f"/api/images/{image_id}",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["filename"] == "detail.jpg"
        assert "image_base64" in data


class TestDeleteImage:
    async def test_delete_image(self, client, auth_headers, test_project):
        # Upload
        upload = await client.post(
            f"/api/projects/{test_project.id}/images",
            files=[("files", ("todelete.jpg", _create_test_image(), "image/jpeg"))],
            headers=auth_headers,
        )
        image_id = upload.json()[0]["id"]

        resp = await client.delete(
            f"/api/images/{image_id}",
            headers=auth_headers,
        )
        assert resp.status_code == 204

    async def test_delete_image_updates_count(self, client, auth_headers, test_project):
        # Upload
        upload = await client.post(
            f"/api/projects/{test_project.id}/images",
            files=[("files", ("count.jpg", _create_test_image(), "image/jpeg"))],
            headers=auth_headers,
        )
        image_id = upload.json()[0]["id"]

        # Get count before
        proj = await client.get(
            f"/api/projects/{test_project.id}",
            headers=auth_headers,
        )
        count_before = proj.json()["image_count"]

        # Delete image
        await client.delete(f"/api/images/{image_id}", headers=auth_headers)

        # Get count after
        proj_after = await client.get(
            f"/api/projects/{test_project.id}",
            headers=auth_headers,
        )
        count_after = proj_after.json()["image_count"]
        assert count_after == count_before - 1


class TestImageMetadataFields:
    async def test_list_images_includes_ph_temperature(self, client, auth_headers, test_project):
        """Image list items include ph and temperature fields (initially null)."""
        await client.post(
            f"/api/projects/{test_project.id}/images",
            files=[("files", ("meta.jpg", _create_test_image(), "image/jpeg"))],
            headers=auth_headers,
        )
        resp = await client.get(
            f"/api/projects/{test_project.id}/images",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        img = resp.json()["images"][0]
        assert "ph" in img
        assert "temperature" in img
        # Initially null before apply-metadata
        assert img["ph"] is None
        assert img["temperature"] is None

    async def test_get_image_includes_ph_temperature(self, client, auth_headers, test_project):
        """Image detail response includes ph and temperature fields."""
        upload = await client.post(
            f"/api/projects/{test_project.id}/images",
            files=[("files", ("detail_meta.jpg", _create_test_image(), "image/jpeg"))],
            headers=auth_headers,
        )
        image_id = upload.json()[0]["id"]

        resp = await client.get(
            f"/api/images/{image_id}",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "ph" in data
        assert "temperature" in data

    async def test_image_metadata_persists_after_apply(self, client, auth_headers, test_project):
        """After apply-metadata, image detail shows the applied pH/temperature."""
        upload = await client.post(
            f"/api/projects/{test_project.id}/images",
            files=[("files", ("persist.jpg", _create_test_image(), "image/jpeg"))],
            headers=auth_headers,
        )
        image_id = upload.json()[0]["id"]

        # Apply metadata from project (ph=8.1, temperature=26.5)
        await client.post(
            f"/api/projects/{test_project.id}/apply-metadata",
            json={"apply_ph": True, "apply_temperature": True},
            headers=auth_headers,
        )

        # Verify via image detail endpoint
        resp = await client.get(
            f"/api/images/{image_id}",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["ph"] == 8.1
        assert data["temperature"] == 26.5

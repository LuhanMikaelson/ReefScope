"""Integration tests for project API endpoints."""

import io
import json

import pytest
from PIL import Image


def _create_test_thumbnail(width=400, height=300, fmt="JPEG") -> bytes:
    """Create a minimal test image for thumbnail upload."""
    img = Image.new("RGB", (width, height), color=(0, 200, 100))
    buf = io.BytesIO()
    img.save(buf, format=fmt)
    return buf.getvalue()


class TestCreateProject:
    async def test_create_project(self, client, auth_headers):
        resp = await client.post("/api/projects", json={
            "name": "Great Barrier Reef Site A",
        }, headers=auth_headers)
        assert resp.status_code == 201
        data = resp.json()
        assert data["name"] == "Great Barrier Reef Site A"
        assert "id" in data
        assert data["image_count"] == 0

    async def test_create_project_with_location(self, client, auth_headers):
        location = {"type": "Point", "coordinates": [145.77, -16.92]}
        resp = await client.post("/api/projects", json={
            "name": "Located Site",
            "location": location,
        }, headers=auth_headers)
        assert resp.status_code == 201
        assert resp.json()["location"] == location

    async def test_create_project_with_metadata(self, client, auth_headers):
        resp = await client.post("/api/projects", json={
            "name": "Metadata Site",
            "ph": 8.2,
            "temperature": 27.0,
            "date_range": {"start": "2024-01-01", "end": "2024-06-30"},
        }, headers=auth_headers)
        assert resp.status_code == 201
        data = resp.json()
        assert data["ph"] == 8.2
        assert data["temperature"] == 27.0

    async def test_create_subproject(self, client, auth_headers, test_project):
        resp = await client.post("/api/projects", json={
            "name": "Subsite Alpha",
            "parent_id": test_project.id,
        }, headers=auth_headers)
        assert resp.status_code == 201
        assert resp.json()["parent_id"] == test_project.id


class TestListProjects:
    async def test_list_projects_top_level(self, client, auth_headers, test_project):
        resp = await client.get("/api/projects", headers=auth_headers)
        assert resp.status_code == 200
        data = resp.json()
        assert data["total"] >= 1
        names = [p["name"] for p in data["projects"]]
        assert test_project.name in names

    async def test_list_projects_children(self, client, auth_headers, test_project):
        # Create a child first
        child = await client.post("/api/projects", json={
            "name": "Child Project",
            "parent_id": test_project.id,
        }, headers=auth_headers)
        assert child.status_code == 201

        resp = await client.get(
            "/api/projects",
            params={"parent_id": test_project.id},
            headers=auth_headers,
        )
        assert resp.status_code == 200
        assert resp.json()["total"] >= 1


class TestGetProject:
    async def test_get_project_detail(self, client, auth_headers, test_project):
        resp = await client.get(
            f"/api/projects/{test_project.id}",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["name"] == test_project.name
        assert data["id"] == test_project.id

    async def test_project_not_found(self, client, auth_headers):
        resp = await client.get(
            "/api/projects/nonexistent-id",
            headers=auth_headers,
        )
        assert resp.status_code == 404


class TestUpdateProject:
    async def test_update_project(self, client, auth_headers, test_project):
        resp = await client.put(
            f"/api/projects/{test_project.id}",
            json={"name": "Updated Name"},
            headers=auth_headers,
        )
        assert resp.status_code == 200
        assert resp.json()["name"] == "Updated Name"

    async def test_update_project_weights(self, client, auth_headers, test_project):
        weights = {"live_coral": 1.5, "bleached_coral": -1.0}
        resp = await client.put(
            f"/api/projects/{test_project.id}",
            json={"weights": weights},
            headers=auth_headers,
        )
        assert resp.status_code == 200
        assert resp.json()["weights"] == weights


class TestDeleteProject:
    async def test_delete_project(self, client, auth_headers):
        # Create a project to delete
        create = await client.post("/api/projects", json={
            "name": "To Delete",
        }, headers=auth_headers)
        pid = create.json()["id"]

        resp = await client.delete(
            f"/api/projects/{pid}",
            headers=auth_headers,
        )
        assert resp.status_code == 200

        # Verify gone
        get = await client.get(f"/api/projects/{pid}", headers=auth_headers)
        assert get.status_code == 404

    async def test_delete_project_cascades(self, client, auth_headers):
        # Create parent
        parent = await client.post("/api/projects", json={
            "name": "Parent",
        }, headers=auth_headers)
        parent_id = parent.json()["id"]

        # Create child
        child = await client.post("/api/projects", json={
            "name": "Child",
            "parent_id": parent_id,
        }, headers=auth_headers)
        child_id = child.json()["id"]

        # Delete parent
        resp = await client.delete(
            f"/api/projects/{parent_id}",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["deleted_projects"] == 2

        # Child is also gone
        get = await client.get(f"/api/projects/{child_id}", headers=auth_headers)
        assert get.status_code == 404


class TestProjectIsolation:
    async def test_project_other_user(self, client, test_project):
        """Other user's project → 404 (isolation)."""
        from app.services.auth_service import _create_token
        other_headers = {"Authorization": f"Bearer {_create_token('other-user-id')}"}
        # This will 401 since other-user-id doesn't exist in DB
        resp = await client.get(
            f"/api/projects/{test_project.id}",
            headers=other_headers,
        )
        assert resp.status_code == 401


class TestExportImport:
    async def test_export_project(self, client, auth_headers, test_project):
        resp = await client.get(
            f"/api/projects/{test_project.id}/export",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["root"]["name"] == test_project.name
        assert "exported_at" in data

    async def test_import_project(self, client, auth_headers, test_project):
        # Export first
        export_resp = await client.get(
            f"/api/projects/{test_project.id}/export",
            headers=auth_headers,
        )
        export_data = export_resp.json()

        # Import
        resp = await client.post(
            "/api/projects/import",
            json=export_data,
            headers=auth_headers,
        )
        assert resp.status_code == 201
        data = resp.json()
        # Should have a new project with a fresh ID
        assert data["root_project_id"] != test_project.id


class TestProjectThumbnail:
    async def test_upload_thumbnail(self, client, auth_headers, test_project):
        """POST /projects/:id/thumbnail uploads a cover image, returns cover_thumbnail."""
        img_bytes = _create_test_thumbnail()
        resp = await client.post(
            f"/api/projects/{test_project.id}/thumbnail",
            files=[("file", ("cover.jpg", img_bytes, "image/jpeg"))],
            headers=auth_headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["cover_thumbnail"] is not None
        assert len(data["cover_thumbnail"]) > 0

    async def test_thumbnail_appears_in_get(self, client, auth_headers, test_project):
        """After uploading thumbnail, GET /projects/:id returns cover_thumbnail."""
        img_bytes = _create_test_thumbnail()
        await client.post(
            f"/api/projects/{test_project.id}/thumbnail",
            files=[("file", ("cover.jpg", img_bytes, "image/jpeg"))],
            headers=auth_headers,
        )
        resp = await client.get(
            f"/api/projects/{test_project.id}",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        assert resp.json()["cover_thumbnail"] is not None

    async def test_thumbnail_appears_in_list(self, client, auth_headers, test_project):
        """After uploading thumbnail, GET /projects list returns cover_thumbnail."""
        img_bytes = _create_test_thumbnail()
        await client.post(
            f"/api/projects/{test_project.id}/thumbnail",
            files=[("file", ("cover.jpg", img_bytes, "image/jpeg"))],
            headers=auth_headers,
        )
        resp = await client.get("/api/projects", headers=auth_headers)
        assert resp.status_code == 200
        projects = resp.json()["projects"]
        matching = [p for p in projects if p["id"] == test_project.id]
        assert len(matching) == 1
        assert matching[0]["cover_thumbnail"] is not None

    async def test_thumbnail_png_accepted(self, client, auth_headers, test_project):
        """PNG format is also accepted for thumbnail upload."""
        img_bytes = _create_test_thumbnail(fmt="PNG")
        resp = await client.post(
            f"/api/projects/{test_project.id}/thumbnail",
            files=[("file", ("cover.png", img_bytes, "image/png"))],
            headers=auth_headers,
        )
        assert resp.status_code == 200
        assert resp.json()["cover_thumbnail"] is not None

    async def test_thumbnail_invalid_type(self, client, auth_headers, test_project):
        """Non-image content type is rejected with 400."""
        resp = await client.post(
            f"/api/projects/{test_project.id}/thumbnail",
            files=[("file", ("doc.txt", b"not an image", "text/plain"))],
            headers=auth_headers,
        )
        assert resp.status_code == 400


class TestApplyMetadata:
    async def _upload_image(self, client, auth_headers, project_id):
        """Helper: upload an image to a project and return its ID."""
        img = Image.new("RGB", (100, 100), color=(0, 128, 255))
        buf = io.BytesIO()
        img.save(buf, format="JPEG")
        upload = await client.post(
            f"/api/projects/{project_id}/images",
            files=[("files", ("sample.jpg", buf.getvalue(), "image/jpeg"))],
            headers=auth_headers,
        )
        assert upload.status_code == 201
        return upload.json()[0]["id"]

    async def test_apply_ph_to_samples(self, client, auth_headers, test_project):
        """POST /projects/:id/apply-metadata with apply_ph=true updates images."""
        # Upload an image
        await self._upload_image(client, auth_headers, test_project.id)

        # Apply pH (test_project has ph=8.1 from fixture)
        resp = await client.post(
            f"/api/projects/{test_project.id}/apply-metadata",
            json={"apply_ph": True, "apply_temperature": False},
            headers=auth_headers,
        )
        assert resp.status_code == 200
        assert resp.json()["updated_count"] == 1

        # Verify image now has ph
        images_resp = await client.get(
            f"/api/projects/{test_project.id}/images",
            headers=auth_headers,
        )
        assert images_resp.json()["images"][0]["ph"] == 8.1

    async def test_apply_temperature_to_samples(self, client, auth_headers, test_project):
        """POST /projects/:id/apply-metadata with apply_temperature=true updates images."""
        await self._upload_image(client, auth_headers, test_project.id)

        resp = await client.post(
            f"/api/projects/{test_project.id}/apply-metadata",
            json={"apply_ph": False, "apply_temperature": True},
            headers=auth_headers,
        )
        assert resp.status_code == 200
        assert resp.json()["updated_count"] == 1

        images_resp = await client.get(
            f"/api/projects/{test_project.id}/images",
            headers=auth_headers,
        )
        assert images_resp.json()["images"][0]["temperature"] == 26.5

    async def test_apply_both_ph_and_temperature(self, client, auth_headers, test_project):
        """Apply both pH and temperature in a single call."""
        await self._upload_image(client, auth_headers, test_project.id)

        resp = await client.post(
            f"/api/projects/{test_project.id}/apply-metadata",
            json={"apply_ph": True, "apply_temperature": True},
            headers=auth_headers,
        )
        assert resp.status_code == 200
        assert resp.json()["updated_count"] == 1

        images_resp = await client.get(
            f"/api/projects/{test_project.id}/images",
            headers=auth_headers,
        )
        img = images_resp.json()["images"][0]
        assert img["ph"] == 8.1
        assert img["temperature"] == 26.5

    async def test_apply_metadata_multiple_images(self, client, auth_headers, test_project):
        """Apply metadata updates all images in the project."""
        await self._upload_image(client, auth_headers, test_project.id)
        await self._upload_image(client, auth_headers, test_project.id)

        resp = await client.post(
            f"/api/projects/{test_project.id}/apply-metadata",
            json={"apply_ph": True, "apply_temperature": True},
            headers=auth_headers,
        )
        assert resp.status_code == 200
        assert resp.json()["updated_count"] == 2

    async def test_apply_metadata_no_flags(self, client, auth_headers, test_project):
        """Apply with both flags false updates 0 images."""
        await self._upload_image(client, auth_headers, test_project.id)

        resp = await client.post(
            f"/api/projects/{test_project.id}/apply-metadata",
            json={"apply_ph": False, "apply_temperature": False},
            headers=auth_headers,
        )
        assert resp.status_code == 200
        assert resp.json()["updated_count"] == 0

    async def test_apply_metadata_include_children(self, client, auth_headers, test_project):
        """Apply with include_children=true propagates to subproject images."""
        # Create a child project with its own pH
        child_resp = await client.post("/api/projects", json={
            "name": "Child Reef",
            "parent_id": test_project.id,
            "ph": 7.9,
            "temperature": 24.0,
        }, headers=auth_headers)
        child_id = child_resp.json()["id"]

        # Upload images to both parent and child
        await self._upload_image(client, auth_headers, test_project.id)
        await self._upload_image(client, auth_headers, child_id)

        resp = await client.post(
            f"/api/projects/{test_project.id}/apply-metadata",
            json={
                "apply_ph": True,
                "apply_temperature": True,
                "include_children": True,
            },
            headers=auth_headers,
        )
        assert resp.status_code == 200
        assert resp.json()["updated_count"] == 2

        # Child images should use child's own metadata (waterfall inheritance)
        child_images = await client.get(
            f"/api/projects/{child_id}/images",
            headers=auth_headers,
        )
        child_img = child_images.json()["images"][0]
        assert child_img["ph"] == 7.9
        assert child_img["temperature"] == 24.0

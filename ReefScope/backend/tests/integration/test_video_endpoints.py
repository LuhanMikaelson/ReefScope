"""Integration tests for the video processing API endpoints.

Upload/list/detail/delete touch real DB + disk (disk redirected to a tmp dir), 
while the streaming segmentation compute, which needs OpenCV decoding and a model, 
is mocked at the background-task boundary.
"""

import pytest

from app.config import settings
from app.db.models import ProjectVideo, User
from app.routers import video as video_router
from app.services import auth_service


@pytest.fixture(autouse=True)
def tmp_upload_dir(tmp_path, monkeypatch):
    """Redirect uploads to a throwaway directory so video files never land in
    the real uploads/ folder."""
    monkeypatch.setattr(settings, "UPLOAD_DIR", tmp_path)
    return tmp_path


def _video_bytes() -> bytes:
    # Upload validation checks extension/MIME/size only — it does not decode the
    # container — so arbitrary bytes with a .mp4 name are sufficient here.
    return b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 256


async def _upload(client, headers, project_id, filename="reef.mp4", ctype="video/mp4", fps=None):
    url = f"/api/projects/{project_id}/videos"
    if fps is not None:
        url += f"?sample_fps={fps}"
    return await client.post(
        url,
        files=[("file", (filename, _video_bytes(), ctype))],
        headers=headers,
    )


class TestUploadVideo:
    async def test_upload_video(self, client, auth_headers, test_project):
        """Verify a valid video uploads and is recorded with status 'uploaded'."""
        resp = await _upload(client, auth_headers, test_project.id)
        assert resp.status_code == 201
        data = resp.json()
        assert data["filename"] == "reef.mp4"
        assert data["project_id"] == test_project.id
        assert data["status"] == "uploaded"
        assert data["task_id"] is None

    async def test_upload_video_invalid_type(self, client, auth_headers, test_project):
        """Verify a non-video extension is rejected with 400."""
        resp = await _upload(
            client, auth_headers, test_project.id, filename="reef.txt", ctype="text/plain"
        )
        assert resp.status_code == 400

    async def test_upload_video_sample_fps_boundary(self, client, auth_headers, test_project):
        """Verify sample_fps boundaries: 0 rejected (gt=0), 30 accepted (le=30)."""
        below = await _upload(client, auth_headers, test_project.id, fps=0)
        assert below.status_code == 422

        above = await _upload(client, auth_headers, test_project.id, fps=31)
        assert above.status_code == 422

        at_max = await _upload(client, auth_headers, test_project.id, fps=30)
        assert at_max.status_code == 201
        assert at_max.json()["sample_fps"] == 30.0


class TestListVideos:
    async def test_list_videos(self, client, auth_headers, test_project):
        """Verify uploaded videos appear in the project's video list."""
        await _upload(client, auth_headers, test_project.id)
        resp = await client.get(
            f"/api/projects/{test_project.id}/videos", headers=auth_headers
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["total"] >= 1
        assert data["videos"][0]["filename"] == "reef.mp4"


class TestAnalyzeVideos:
    async def test_analyze_videos_creates_tasks(
        self, client, auth_headers, test_project, monkeypatch
    ):
        """Verify analyze returns a video_id->task_id map and marks the video pending."""

        async def _fake_segmentation(app, task_id, video_id, inference_mode="offline", user_id=""):
            await video_router.video_task_manager.complete_task(task_id, {"video_id": video_id})

        monkeypatch.setattr(video_router, "_run_video_segmentation", _fake_segmentation)

        video_id = (await _upload(client, auth_headers, test_project.id)).json()["id"]

        resp = await client.post(
            "/api/videos/analyze",
            json={"video_ids": [video_id], "inference_mode": "offline"},
            headers=auth_headers,
        )
        assert resp.status_code == 200
        task_ids = resp.json()["task_ids"]
        assert video_id in task_ids
        assert task_ids[video_id]

    async def test_analyze_video_already_running(
        self, client, auth_headers, test_project, test_db
    ):
        """Verify re-analyzing a running video returns its existing task id."""
        video_id = (await _upload(client, auth_headers, test_project.id)).json()["id"]

        # Mark the record as already running with a known task id.
        video = await test_db.get(ProjectVideo, video_id)
        video.status = "running"
        video.task_id = "existing-task-123"
        await test_db.commit()

        resp = await client.post(
            "/api/videos/analyze",
            json={"video_ids": [video_id], "inference_mode": "offline"},
            headers=auth_headers,
        )
        assert resp.status_code == 200
        assert resp.json()["task_ids"][video_id] == "existing-task-123"


class TestVideoDetailAndStatus:
    async def test_get_video_detail(self, client, auth_headers, test_project):
        """Verify detail returns project id, no output yet, no aggregate stats."""
        video_id = (await _upload(client, auth_headers, test_project.id)).json()["id"]
        resp = await client.get(f"/api/videos/{video_id}", headers=auth_headers)
        assert resp.status_code == 200
        data = resp.json()
        assert data["project_id"] == test_project.id
        assert data["output_available"] is False
        assert data["aggregate_class_stats"] is None

    async def test_get_video_status(self, client, auth_headers, test_project):
        """Verify status of a freshly uploaded (un-analyzed) video is 'uploaded'."""
        video_id = (await _upload(client, auth_headers, test_project.id)).json()["id"]
        resp = await client.get(f"/api/videos/{video_id}/status", headers=auth_headers)
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "uploaded"
        assert data["progress"] == 0.0

    async def test_get_video_not_found(self, client, auth_headers):
        """Verify an unknown video id returns 404."""
        resp = await client.get("/api/videos/does-not-exist", headers=auth_headers)
        assert resp.status_code == 404


class TestVideoDownloadDeleteOwnership:
    async def test_download_before_complete(self, client, auth_headers, test_project):
        """Verify downloading before processing finishes returns 404."""
        video_id = (await _upload(client, auth_headers, test_project.id)).json()["id"]
        resp = await client.get(f"/api/videos/{video_id}/download", headers=auth_headers)
        assert resp.status_code == 404

    async def test_delete_video(self, client, auth_headers, test_project):
        """Verify a video can be deleted and is then no longer retrievable."""
        video_id = (await _upload(client, auth_headers, test_project.id)).json()["id"]
        delete = await client.delete(f"/api/videos/{video_id}", headers=auth_headers)
        assert delete.status_code == 204

        gone = await client.get(f"/api/videos/{video_id}", headers=auth_headers)
        assert gone.status_code == 404

    async def test_video_other_user(self, client, auth_headers, test_project, test_db):
        """Verify a different user cannot access another user's video (404)."""
        video_id = (await _upload(client, auth_headers, test_project.id)).json()["id"]

        other = User(
            username="intruder",
            email="intruder@example.com",
            password_hash=auth_service._hash_password("intruderpass"),
            security_question="q",
            security_answer_hash=auth_service._hash_password("a"),
        )
        test_db.add(other)
        await test_db.commit()
        await test_db.refresh(other)
        other_headers = {"Authorization": f"Bearer {auth_service._create_token(other.id)}"}

        resp = await client.get(f"/api/videos/{video_id}", headers=other_headers)
        assert resp.status_code == 404

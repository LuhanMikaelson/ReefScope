"""Integration tests for the online/offline inference API endpoints.

The heavy segmentation compute (local model and the HuggingFace Space API) 
is mocked at the service boundary so the tests stay fast and deterministic 
and never touch the network or a real model.
"""

import asyncio
import io

import numpy as np
import pytest
from PIL import Image

from app.services import inference_engine, settings_service
from app.routers import inference as inference_router


def _create_test_image(width=64, height=64, fmt="JPEG") -> bytes:
    img = Image.new("RGB", (width, height), color=(0, 128, 255))
    buf = io.BytesIO()
    img.save(buf, format=fmt)
    return buf.getvalue()


def _fake_segmentation_output():
    """A minimal (label_map, color_overlay, class_stats) triple that _build_result
    can encode exactly like a real segmentation result."""
    label_map = np.zeros((8, 8), dtype=np.uint8)
    color_overlay = np.zeros((8, 8, 3), dtype=np.uint8)
    class_stats = {0: {"name": "water", "pixel_count": 64, "percentage": 100.0}}
    return label_map, color_overlay, class_stats


@pytest.fixture
def mock_inference(monkeypatch):
    """Mock both inference backends and HF-token retrieval so submitted tasks
    complete deterministically without a model or network call."""

    def _fake_engine_segment(self, image, *args, **kwargs):
        return _fake_segmentation_output()

    class _FakeOnlineClient:
        def __init__(self, api_token=None):
            self._api_token = api_token

        async def segment_image(self, image):
            return _fake_segmentation_output()

    async def _fake_token(db, user_id):
        return None

    monkeypatch.setattr(
        inference_engine.InferenceEngine, "segment_image", _fake_engine_segment
    )
    monkeypatch.setattr(inference_router, "OnlineInferenceClient", _FakeOnlineClient)
    monkeypatch.setattr(settings_service, "get_decrypted_hf_token", _fake_token)


async def _poll_task(client, headers, task_id, timeout=5.0):
    """Poll the task-status endpoint until the background job finishes."""
    loop = asyncio.get_event_loop()
    deadline = loop.time() + timeout
    data = {}
    while loop.time() < deadline:
        resp = await client.get(f"/api/inference/task/{task_id}", headers=headers)
        data = resp.json()
        if data["status"] in ("completed", "failed"):
            return data
        await asyncio.sleep(0.05)
    return data


class TestModelStatus:
    async def test_model_status(self, client):
        """Verify model status endpoint reports loaded flag and device info."""
        resp = await client.get("/api/inference/model/status")
        assert resp.status_code == 200
        data = resp.json()
        assert set(data) == {"loaded", "model_id", "device", "cache_dir"}
        assert data["loaded"] is False
        assert data["device"] == "cpu"


class TestSubmitInference:
    async def test_submit_inference_offline(self, client, auth_headers, mock_inference):
        """Verify offline submission returns a task id with pending status."""
        resp = await client.post(
            "/api/inference/run?mode=offline",
            files=[("file", ("reef.jpg", _create_test_image(), "image/jpeg"))],
            headers=auth_headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["task_id"]
        assert data["status"] == "pending"

    async def test_submit_inference_online(self, client, auth_headers, mock_inference):
        """Verify online submission routes to the (mocked) HF client and completes."""
        resp = await client.post(
            "/api/inference/run?mode=online",
            files=[("file", ("reef.jpg", _create_test_image(), "image/jpeg"))],
            headers=auth_headers,
        )
        assert resp.status_code == 200
        task_id = resp.json()["task_id"]
        result = await _poll_task(client, auth_headers, task_id)
        assert result["status"] == "completed"

    async def test_submit_inference_invalid_mode(self, client, auth_headers, mock_inference):
        """Verify a mode outside ^(online|offline)$ is rejected by validation."""
        resp = await client.post(
            "/api/inference/run?mode=bogus",
            files=[("file", ("reef.jpg", _create_test_image(), "image/jpeg"))],
            headers=auth_headers,
        )
        assert resp.status_code == 422

    async def test_submit_inference_non_image(self, client, auth_headers, mock_inference):
        """Verify a non-image content type is rejected with 400."""
        resp = await client.post(
            "/api/inference/run?mode=offline",
            files=[("file", ("notes.txt", b"not an image", "text/plain"))],
            headers=auth_headers,
        )
        assert resp.status_code == 400

    async def test_submit_inference_oversize(self, client, auth_headers, mock_inference, monkeypatch):
        """Verify an image exceeding the configured size limit is rejected (BVA)."""
        from app.config import settings

        monkeypatch.setattr(settings, "MAX_IMAGE_SIZE_MB", 0)
        resp = await client.post(
            "/api/inference/run?mode=offline",
            files=[("file", ("big.jpg", _create_test_image(), "image/jpeg"))],
            headers=auth_headers,
        )
        assert resp.status_code == 400
        assert "exceeds" in resp.json()["detail"].lower()

    async def test_submit_inference_unauthorized(self, client, mock_inference):
        """Verify submission without a bearer token is rejected."""
        resp = await client.post(
            "/api/inference/run?mode=offline",
            files=[("file", ("reef.jpg", _create_test_image(), "image/jpeg"))],
        )
        assert resp.status_code in (401, 403)


class TestTaskStatus:
    async def test_get_task_status_completed(self, client, auth_headers, mock_inference):
        """Verify a completed task returns the encoded segmentation result."""
        submit = await client.post(
            "/api/inference/run?mode=offline",
            files=[("file", ("reef.jpg", _create_test_image(), "image/jpeg"))],
            headers=auth_headers,
        )
        task_id = submit.json()["task_id"]
        result = await _poll_task(client, auth_headers, task_id)
        assert result["status"] == "completed"
        assert result["progress"] == 1.0
        assert result["result"]["overlay_base64"]
        assert result["result"]["label_map_base64"]
        assert result["result"]["image_width"] == 64
        assert result["result"]["image_height"] == 64

    async def test_get_task_status_not_found(self, client, auth_headers):
        """Verify polling an unknown task id returns 404."""
        resp = await client.get(
            "/api/inference/task/does-not-exist", headers=auth_headers
        )
        assert resp.status_code == 404

    async def test_online_inference_failure_marks_task_failed(
        self, client, auth_headers, monkeypatch
    ):
        """Verify an error from the online backend marks the task failed."""

        class _FailingClient:
            def __init__(self, api_token=None):
                pass

            async def segment_image(self, image):
                raise RuntimeError("HF Space unavailable")

        async def _fake_token(db, user_id):
            return None

        monkeypatch.setattr(inference_router, "OnlineInferenceClient", _FailingClient)
        monkeypatch.setattr(settings_service, "get_decrypted_hf_token", _fake_token)

        submit = await client.post(
            "/api/inference/run?mode=online",
            files=[("file", ("reef.jpg", _create_test_image(), "image/jpeg"))],
            headers=auth_headers,
        )
        task_id = submit.json()["task_id"]
        result = await _poll_task(client, auth_headers, task_id)
        assert result["status"] == "failed"
        assert result["error"]

import asyncio
import base64
import io
import logging

import numpy as np
from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile
from PIL import Image

from app.config import settings
from app.db.database import AsyncSessionLocal
from app.db.models import User
from app.dependencies import get_current_user
from app.services import settings_service
from app.models.inference import (
    InferenceResult,
    InferenceSubmitResponse,
    InferenceTaskStatus,
    ModelStatusResponse,
)
from app.services.inference_engine import InferenceEngine
from app.services.online_inference import OnlineInferenceClient
from app.services.task_manager import TaskManager, TaskStatus

logger = logging.getLogger(__name__)
router = APIRouter(tags=["inference"])

# Module-level task manager (shared across requests)
task_manager = TaskManager()


@router.get("/model/status", response_model=ModelStatusResponse)
async def get_model_status(request: Request):
    """Check if model is loaded and get device info."""
    mm = request.app.state.model_manager
    return mm.get_status()


@router.post("/model/load")
async def load_model(
    request: Request,
    model_id: str = None,
    current_user: User = Depends(get_current_user),
):
    """Trigger model download/load. First call downloads from HF Hub."""
    mm = request.app.state.model_manager
    try:
        mm.load_model(model_id)
        return {"status": "loaded", "model_id": mm.current_model_id}
    except Exception as e:
        logger.exception("Failed to load model")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/run", response_model=InferenceSubmitResponse)
async def submit_inference(
    request: Request,
    file: UploadFile = File(...),
    mode: str = Query("offline", pattern="^(online|offline)$"),
    current_user: User = Depends(get_current_user),
):
    """Submit an image for segmentation. Returns a task_id for polling."""
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(400, "File must be an image")

    contents = await file.read()
    if len(contents) > settings.MAX_IMAGE_SIZE_MB * 1024 * 1024:
        raise HTTPException(
            400, f"Image exceeds {settings.MAX_IMAGE_SIZE_MB}MB limit"
        )

    image = Image.open(io.BytesIO(contents)).convert("RGB")
    task_id = await task_manager.create_task()

    if mode == "offline":
        asyncio.create_task(
            _run_offline_inference(request.app, task_id, image, current_user.id)
        )
    else:
        asyncio.create_task(_run_online_inference(task_id, image, current_user.id))

    return InferenceSubmitResponse(task_id=task_id, status="pending")


@router.get("/task/{task_id}", response_model=InferenceTaskStatus)
async def get_task_status(
    task_id: str,
    current_user: User = Depends(get_current_user),
):
    """Poll for inference task progress and result."""
    task = await task_manager.get_task(task_id)
    if task is None:
        raise HTTPException(404, "Task not found")

    response = InferenceTaskStatus(
        task_id=task.id,
        status=task.status.value,
        progress=task.progress,
        error=task.error,
    )

    if task.status == TaskStatus.COMPLETED and task.result:
        response.result = task.result

    return response


async def _run_offline_inference(app, task_id: str, image: Image.Image, user_id: str):
    """Background coroutine for offline (local model) inference."""
    try:
        mm = app.state.model_manager
        async with AsyncSessionLocal() as db:
            token = await settings_service.get_decrypted_hf_token(db, user_id)
        mm.load_model(token=token)
        engine = InferenceEngine(mm)

        async def progress_cb(p: float):
            await task_manager.update_progress(task_id, p)

        loop = asyncio.get_event_loop()
        label_map, color_overlay, class_stats = await loop.run_in_executor(
            None,
            lambda: engine.segment_image(image),
        )

        result = _build_result(image, label_map, color_overlay, class_stats)
        await task_manager.complete_task(task_id, result)
    except Exception as e:
        logger.exception("Inference failed for task %s", task_id)
        await task_manager.fail_task(task_id, str(e))


async def _run_online_inference(task_id: str, image: Image.Image, user_id: str):
    """Background coroutine for online (HF API) inference."""
    try:
        await task_manager.update_progress(task_id, 0.1)
        async with AsyncSessionLocal() as db:
            token = await settings_service.get_decrypted_hf_token(db, user_id)
        client = OnlineInferenceClient(api_token=token)
        label_map, color_overlay, class_stats = await client.segment_image(
            image
        )

        result = _build_result(image, label_map, color_overlay, class_stats)
        await task_manager.complete_task(task_id, result)
    except Exception as e:
        logger.exception("Online inference failed for task %s", task_id)
        await task_manager.fail_task(task_id, str(e))


def _build_result(
    image: Image.Image,
    label_map: np.ndarray,
    color_overlay: np.ndarray,
    class_stats: dict,
) -> dict:
    """Encode inference outputs to a serializable result dict."""
    # Encode overlay as base64 PNG
    overlay_img = Image.fromarray(color_overlay.astype(np.uint8))
    buf = io.BytesIO()
    overlay_img.save(buf, format="PNG")
    overlay_b64 = base64.b64encode(buf.getvalue()).decode("utf-8")

    # Encode label map as base64 numpy
    label_buf = io.BytesIO()
    np.save(label_buf, label_map)
    label_b64 = base64.b64encode(label_buf.getvalue()).decode("utf-8")

    return InferenceResult(
        overlay_base64=overlay_b64,
        label_map_base64=label_b64,
        class_stats=class_stats,
        image_width=image.size[0],
        image_height=image.size[1],
    ).model_dump()

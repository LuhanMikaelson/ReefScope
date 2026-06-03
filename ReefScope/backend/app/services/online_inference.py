import asyncio
import base64
import io
import logging
from typing import Dict, List, Tuple

import httpx
import numpy as np
from PIL import Image

from app.config import settings
from app.core.coralscapes import ID_TO_LABEL, LABEL_TO_ID, get_color_map_array

logger = logging.getLogger(__name__)


class OnlineInferenceClient:
    """Calls the self-hosted HF Space inference API for image segmentation."""

    def __init__(self, api_token: str = None):
        self._api_token = api_token or settings.HF_API_TOKEN
        space_url = (settings.HF_SPACE_URL or "").rstrip("/")
        if not space_url:
            raise RuntimeError(
                "HF_SPACE_URL is not set. Add it to your .env file: "
                "HF_SPACE_URL=https://<username>-<space-name>.hf.space"
            )
        self._url = f"{space_url}/predict"

    async def segment_image(
        self, image: Image.Image
    ) -> Tuple[np.ndarray, np.ndarray, Dict]:
        """Send image to the HF Space and parse the segmentation response."""
        buf = io.BytesIO()
        image.convert("RGB").save(buf, format="PNG")
        image_bytes = buf.getvalue()

        headers = {}
        if self._api_token:
            headers["Authorization"] = f"Bearer {self._api_token}"

        # Retry up to 3 times on 503 (Space cold-start)
        max_retries = 3
        for attempt in range(max_retries):
            async with httpx.AsyncClient(timeout=180.0) as client:
                response = await client.post(
                    self._url,
                    headers=headers,
                    content=image_bytes,
                )

            if response.status_code == 503:
                wait = 30
                logger.warning(
                    "Space cold-start (attempt %d/%d), waiting %ds",
                    attempt + 1, max_retries, wait,
                )
                await asyncio.sleep(wait)
                continue

            if not response.is_success:
                try:
                    body = response.json()
                except Exception:
                    body = response.text
                logger.error("Space API %d: %s", response.status_code, body)

            response.raise_for_status()
            break
        else:
            response.raise_for_status()

        segments: List[dict] = response.json()

        w, h = image.size
        label_map = np.zeros((h, w), dtype=np.uint8)

        for seg in segments:
            label_name = seg["label"]
            # Space may return numeric IDs if model's id2label is int→int
            if str(label_name).lstrip("-").isdigit():
                class_id = int(label_name)
            else:
                class_id = LABEL_TO_ID.get(str(label_name), 0)
            mask_bytes = base64.b64decode(seg["mask"])
            mask_img = Image.open(io.BytesIO(mask_bytes)).convert("L")
            mask_arr = np.array(mask_img.resize((w, h), Image.NEAREST))
            label_map[mask_arr > 127] = class_id

        color_map = get_color_map_array()
        color_overlay = color_map[label_map]

        total_pixels = label_map.size
        unique, counts = np.unique(label_map, return_counts=True)
        class_stats = {}
        for cid, cnt in zip(unique, counts):
            class_stats[int(cid)] = {
                "name": ID_TO_LABEL.get(int(cid), f"unknown_{cid}"),
                "pixel_count": int(cnt),
                "percentage": round(float(cnt / total_pixels * 100), 4),
            }

        return label_map, color_overlay, class_stats

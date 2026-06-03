import logging
from typing import Callable, Dict, Optional, Tuple

import cv2
import numpy as np
from PIL import Image

from app.core.coralscapes import ID_TO_LABEL, NUM_CLASSES, get_color_map_array

# Inline SegformerImageProcessor equivalent — avoids bundling transformers
# (and its safetensors.torch → torch chain) in the frozen app.
# Verified bit-exact against SegformerImageProcessor.from_pretrained(model_id)
# with do_resize=False, rescale_factor=1/255, ImageNet mean/std.
_IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32).reshape(3, 1, 1)
_IMAGENET_STD  = np.array([0.229, 0.224, 0.225], dtype=np.float32).reshape(3, 1, 1)


def _preprocess(img_hwc: np.ndarray) -> np.ndarray:
    """(H, W, 3) uint8 → (1, 3, H, W) float32, rescaled and ImageNet-normalised."""
    x = img_hwc.astype(np.float32) / 255.0
    x = x.transpose(2, 0, 1)          # HWC → CHW
    x = (x - _IMAGENET_MEAN) / _IMAGENET_STD
    return x[np.newaxis]               # add batch dim

logger = logging.getLogger(__name__)


def _resize_logits(logits_np: np.ndarray, target_h: int, target_w: int) -> np.ndarray:
    """Bilinear-resize logits (1, C, h, w) → (1, C, target_h, target_w) using cv2."""
    C = logits_np.shape[1]
    out = np.empty((1, C, target_h, target_w), dtype=np.float32)
    for c in range(C):
        out[0, c] = cv2.resize(
            logits_np[0, c], (target_w, target_h), interpolation=cv2.INTER_LINEAR
        )
    return out


class InferenceEngine:
    """Performs semantic segmentation with sliding window on arbitrary-sized images."""

    def __init__(self, model_manager):
        self._mm = model_manager

    @staticmethod
    def _resize_image(image: Image.Image, target_size: int = 1024) -> Image.Image:
        """Resize so shorter side equals target_size, preserving aspect ratio."""
        w, h = image.size
        if w < h:
            new_w = target_size
            new_h = int(h * target_size / w)
        else:
            new_h = target_size
            new_w = int(w * target_size / h)
        return image.resize((new_w, new_h), Image.BILINEAR)

    def segment_image(
        self,
        image: Image.Image,
        crop_size: Tuple[int, int] = (1024, 1024),
        progress_callback: Optional[Callable[[float], None]] = None,
    ) -> Tuple[np.ndarray, np.ndarray, Dict]:
        """
        Run sliding-window inference.

        Returns:
            label_map: shape (orig_H, orig_W), values 0-39
            color_overlay: shape (orig_H, orig_W, 3), uint8 RGB
            class_stats: dict mapping class_id -> {name, pixel_count, percentage}
        """
        session = self._mm.get_model()

        original_size = image.size  # (W, H)
        resized = self._resize_image(image, target_size=crop_size[0])

        img_array = np.array(resized).transpose(2, 0, 1).astype(np.float32)  # (3, H, W)
        _, h_img, w_img = img_array.shape
        h_crop, w_crop = crop_size

        # Calculate grid with 1.5x overlap
        h_grids = max(1, int(np.round(1.5 * h_img / h_crop))) if h_img > h_crop else 1
        w_grids = max(1, int(np.round(1.5 * w_img / w_crop))) if w_img > w_crop else 1

        h_stride = (
            int((h_img - h_crop + h_grids - 1) / (h_grids - 1))
            if h_grids > 1
            else h_crop
        )
        w_stride = (
            int((w_img - w_crop + w_grids - 1) / (w_grids - 1))
            if w_grids > 1
            else w_crop
        )

        preds = np.zeros((1, NUM_CLASSES, h_img, w_img), dtype=np.float32)
        count_mat = np.zeros((1, 1, h_img, w_img), dtype=np.float32)

        total_crops = h_grids * w_grids
        crop_idx = 0

        for h_idx in range(h_grids):
            for w_idx in range(w_grids):
                y1 = h_idx * h_stride
                x1 = w_idx * w_stride
                y2 = min(y1 + h_crop, h_img)
                x2 = min(x1 + w_crop, w_img)
                y1 = max(y2 - h_crop, 0)
                x1 = max(x2 - w_crop, 0)

                crop_np = img_array[:, y1:y2, x1:x2].transpose(1, 2, 0)  # (H, W, 3)
                pixel_values = _preprocess(crop_np)
                logits_np = session.run(
                    ["logits"], {"pixel_values": pixel_values}
                )[0]  # (1, 40, H/4, W/4)

                # Resize logits to crop dimensions
                logits = _resize_logits(logits_np, y2 - y1, x2 - x1)

                preds[:, :, y1:y2, x1:x2] += logits
                count_mat[:, :, y1:y2, x1:x2] += 1

                crop_idx += 1
                if progress_callback:
                    progress_callback(crop_idx / total_crops)

        # Average overlapping predictions and take argmax
        preds /= count_mat
        label_map = np.argmax(preds, axis=1).squeeze(0).astype(np.uint8)

        # Resize label map back to original image size (W, H order for cv2)
        label_map_resized = cv2.resize(
            label_map,
            (original_size[0], original_size[1]),
            interpolation=cv2.INTER_NEAREST,
        ).astype(np.uint8)

        # Generate colored overlay
        color_map = get_color_map_array()
        color_overlay = color_map[label_map_resized]

        # Compute class statistics
        class_stats = self._compute_class_stats(label_map_resized)

        return label_map_resized, color_overlay, class_stats

    @staticmethod
    def _compute_class_stats(label_map: np.ndarray) -> Dict:
        total_pixels = label_map.size
        unique, counts = np.unique(label_map, return_counts=True)
        stats = {}
        for class_id, count in zip(unique, counts):
            stats[int(class_id)] = {
                "name": ID_TO_LABEL.get(int(class_id), f"unknown_{class_id}"),
                "pixel_count": int(count),
                "percentage": round(float(count / total_pixels * 100), 4),
            }
        return stats

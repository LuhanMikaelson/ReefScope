import logging
from pathlib import Path
from typing import Optional

import sys

import onnxruntime as ort

from app.runtime_paths import is_frozen, resource_dir

logger = logging.getLogger(__name__)


def _build_providers() -> list[str]:
    """Return the ORT provider list for the current platform.

    Only list providers confirmed to work with SegFormer to avoid silent
    fallbacks or runtime errors from partially-supported EPs.

    CoreML EP is intentionally excluded: it only supports ~45 % of SegFormer's
    ops and fails mid-inference on macOS.  CPU inference is fast enough for a
    1024×1024 segmentation crop and avoids the runtime error.

    Windows gets CUDA (NVIDIA) and DirectML (any GPU) before CPU fallback.
    """
    available = set(ort.get_available_providers())
    candidates = (
        ["CUDAExecutionProvider", "DmlExecutionProvider"]
        if sys.platform == "win32"
        else []
    )
    return [p for p in candidates if p in available] + ["CPUExecutionProvider"]


_PROVIDER_PRIORITY = _build_providers()


class ModelManager:
    """Manages model lifecycle: download, cache, load, swap, unload."""

    def __init__(self, cache_dir: Path, default_model_id: str):
        self._cache_dir = cache_dir
        self._cache_dir.mkdir(parents=True, exist_ok=True)
        self._default_model_id = default_model_id
        self._session: Optional[ort.InferenceSession] = None
        self._current_model_id: Optional[str] = None

    @property
    def device(self) -> str:
        """Return the active ONNX Runtime execution provider, or 'unloaded'."""
        if self._session is None:
            return "unloaded"
        providers = self._session.get_providers()
        return providers[0] if providers else "CPUExecutionProvider"

    @property
    def is_loaded(self) -> bool:
        return self._session is not None

    @property
    def current_model_id(self) -> Optional[str]:
        return self._current_model_id

    def _is_model_cached(self, model_id: str) -> bool:
        """Return True if model files already exist in the local HF cache."""
        safe_id = "models--" + model_id.replace("/", "--")
        snapshots = self._cache_dir / safe_id / "snapshots"
        return snapshots.exists() and any(snapshots.iterdir())

    def _onnx_path(self, model_id: str) -> Path:
        """Return the path to the ONNX file.

        Frozen (packaged app): the file is bundled by PyInstaller at build time
        and lives in resource_dir() — torch is not available at runtime.
        Dev: the file lives in the cache dir and is generated on first load.
        """
        if is_frozen():
            return resource_dir() / "reefscope_segformer.onnx"
        safe_id = model_id.replace("/", "--")
        return self._cache_dir / f"{safe_id}.onnx"

    def _export_to_onnx(self, model_id: str, token: Optional[str], out: Path) -> None:
        """Download the HF model and export it to ONNX (dev mode only, runs once)."""
        import torch  # dev-only: not available in the frozen bundle
        from transformers import SegformerForSemanticSegmentation

        logger.info("Exporting %s → %s (one-time, ~60 s) …", model_id, out)
        cached = self._is_model_cached(model_id)
        model = SegformerForSemanticSegmentation.from_pretrained(
            model_id,
            cache_dir=str(self._cache_dir),
            local_files_only=cached,
            token=token or None,
        ).eval()

        dummy = torch.zeros(1, 3, 1024, 1024)
        torch.onnx.export(
            model,
            (dummy,),
            str(out),
            opset_version=17,
            input_names=["pixel_values"],
            output_names=["logits"],
            dynamic_axes={"pixel_values": {0: "batch"}, "logits": {0: "batch"}},
            dynamo=False,
        )
        logger.info("ONNX export complete: %s (%.0f MB)", out, out.stat().st_size / 1e6)

    def load_model(self, model_id: Optional[str] = None, token: Optional[str] = None) -> None:
        """Load model from ONNX file.

        Frozen: uses the file bundled by PyInstaller (no torch required).
        Dev: generates the ONNX file from HF Hub on first call, then reuses it.
        """
        model_id = model_id or self._default_model_id

        if self._current_model_id == model_id and self._session is not None:
            logger.info("Model %s already loaded, skipping.", model_id)
            return

        self.unload()

        onnx_path = self._onnx_path(model_id)
        if not onnx_path.exists():
            if is_frozen():
                raise FileNotFoundError(
                    f"Bundled ONNX model not found at {onnx_path}. "
                    "Re-build the app with: python3 build.py"
                )
            self._export_to_onnx(model_id, token, onnx_path)

        logger.info("Loading ONNX session from %s", onnx_path)
        self._session = ort.InferenceSession(
            str(onnx_path), providers=_PROVIDER_PRIORITY
        )
        self._current_model_id = model_id
        logger.info("Model loaded — active provider: %s", self.device)

    def load_custom_model(self, model_path: Path) -> None:
        """Load a user-provided model from a local directory (exports ONNX on first use)."""
        self.unload()
        onnx_path = model_path / "model.onnx"
        if not onnx_path.exists():
            import torch  # dev-only
            from transformers import SegformerForSemanticSegmentation

            logger.info("Exporting custom model %s → ONNX …", model_path)
            model = SegformerForSemanticSegmentation.from_pretrained(
                str(model_path)
            ).eval()
            dummy = torch.zeros(1, 3, 1024, 1024)
            torch.onnx.export(
                model, (dummy,), str(onnx_path),
                opset_version=17,
                input_names=["pixel_values"], output_names=["logits"],
                dynamic_axes={"pixel_values": {0: "batch"}, "logits": {0: "batch"}},
                dynamo=False,
            )

        self._session = ort.InferenceSession(str(onnx_path), providers=_PROVIDER_PRIORITY)
        self._current_model_id = str(model_path)

    def get_model(self) -> ort.InferenceSession:
        if self._session is None:
            self.load_model()
        return self._session  # type: ignore[return-value]

    def unload(self) -> None:
        """Free model from memory."""
        if self._session is not None:
            del self._session
            self._session = None
            self._current_model_id = None
            logger.info("Model unloaded")

    def get_status(self) -> dict:
        return {
            "loaded": self.is_loaded,
            "model_id": self._current_model_id,
            "device": self.device,
            "cache_dir": str(self._cache_dir),
        }

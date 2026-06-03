import secrets
from typing import Optional
from pydantic_settings import SettingsConfigDict
from pathlib import Path
from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings
from functools import lru_cache

from app.runtime_paths import resource_dir, data_dir, is_frozen

# Resolved once at import. RESOURCE_DIR holds read-only bundled assets (alembic
# migrations, the built frontend); DATA_DIR is the writable per-user location
# for the DB, uploads, model cache and the .env file. In development both
# resolve to backend/, preserving the original layout.
_RESOURCE_DIR = resource_dir()
_DATA_DIR = data_dir()

# Static files (served at /static, holds generated result overlays). Historically
# this lived at backend/app/static in development, so keep it there when running
# from source. When frozen that path is inside the read-only bundle, so redirect
# it to the writable user data dir like the other runtime paths.
_STATIC_DIR = (_DATA_DIR / "static") if is_frozen() else (_RESOURCE_DIR / "app" / "static")


class Settings(BaseSettings):
    """
    Application settings and configuration parameters.
    Reads from environment variables and the .env file.
    """
    APP_NAME: str = Field(default="ReefScope", description="Name of the application")
    BACKEND_PORT: int = Field(default=8000, ge=1, le=65535, description="Backend server port")
    FRONTEND_PORT: int = Field(default=5173, ge=1, le=65535, description="Frontend server port")

    # Paths
    # BASE_DIR points at read-only resources (used to locate alembic when frozen);
    # DATA_DIR is the writable root for everything the app creates at runtime.
    BASE_DIR: Path = _RESOURCE_DIR
    DATA_DIR: Path = _DATA_DIR
    MODEL_CACHE_DIR: Path = Field(
        default=_DATA_DIR / "model_cache", description="Directory for caching ML models"
    )
    STATIC_DIR: Path = Field(
        default=_STATIC_DIR, description="Directory for static files"
    )
    UPLOAD_DIR: Path = Field(
        default=_DATA_DIR / "uploads", description="Directory for uploaded files"
    )
    DB_PATH: Path = Field(
        default=_DATA_DIR / "reefscope.db", description="Path to the SQLite database file"
    )

    # Model
    DEFAULT_MODEL_ID: str = Field(
        default="EPFL-ECEO/segformer-b2-finetuned-coralscapes-1024-1024",
        description="HuggingFace model ID for segmentation"
    )
    NUM_CLASSES: int = Field(default=40, gt=0, description="Number of segmentation classes")
    CROP_SIZE: int = Field(default=1024, gt=0, description="Image crop size for the model")

    # Inference
    MAX_IMAGE_SIZE_MB: int = Field(default=50, gt=0, description="Maximum allowed image size in MB")
    INFERENCE_TIMEOUT_SECONDS: int = Field(default=300, gt=0, description="Timeout for inference tasks")

    # HF API (optional, for online mode)
    HF_API_TOKEN: Optional[str] = Field(
        default=None, description="Optional HuggingFace API token for online mode"
    )
    HF_SPACE_URL: Optional[str] = Field(
        default="https://luhanm-reefscope-inference.hf.space",
        description="Base URL of the deployed HF Space"
    )

    # Auth
    SECRET_KEY: Optional[str] = Field(default=None, description="Cryptographic secret key. Auto-generated on first run.")
    SECRET_KEY_PREVIOUS: Optional[str] = Field(default=None, description="Previous secret key, retained during rotation grace period.")
    SECRET_KEY_CREATED_AT: Optional[str] = Field(default=None, description="ISO timestamp of when SECRET_KEY was generated.")
    KEY_ROTATION_DAYS: int = Field(default=90, gt=0, description="Days before SECRET_KEY is automatically rotated.")
    SESSION_EXPIRY_HOURS: int = Field(default=72, gt=0, description="Session expiration time in hours")

    model_config = SettingsConfigDict(env_file=str(_DATA_DIR / ".env"), extra="ignore")

def _update_env_file(env_path: Path, updates: dict) -> None:
    """Update or add key=value pairs in .env, preserving all other content."""
    existing = env_path.read_text() if env_path.exists() else ""
    lines = existing.splitlines()
    written: set = set()
    new_lines = []
    for line in lines:
        if "=" in line and not line.startswith("#"):
            k = line.partition("=")[0].strip()
            if k in updates:
                new_lines.append(f"{k}={updates[k]}")
                written.add(k)
            else:
                new_lines.append(line)
        else:
            new_lines.append(line)
    for k, v in updates.items():
        if k not in written:
            new_lines.append(f"{k}={v}")
    env_path.write_text("\n".join(new_lines).rstrip("\n") + "\n")


def _ensure_and_rotate_secret_key() -> None:
    """Auto-generate SECRET_KEY on first run; rotate automatically after KEY_ROTATION_DAYS.

    Key rotation is a backend/ops concern — users never need to manage this.
    To force rotation or override externally: set SECRET_KEY as an environment variable.
    On rotation, the old key is kept as SECRET_KEY_PREVIOUS for the grace period
    (SESSION_EXPIRY_HOURS, default 72h) so existing sessions remain valid.
    """
    import os
    from datetime import datetime, timezone

    if os.environ.get("SECRET_KEY"):
        return  # Managed externally (CI/deployment) — skip file management

    env_path = _DATA_DIR / ".env"
    existing = env_path.read_text() if env_path.exists() else ""

    env_vars: dict = {}
    for line in existing.splitlines():
        if "=" in line and not line.startswith("#"):
            k, _, v = line.partition("=")
            env_vars[k.strip()] = v.strip()

    current_key = env_vars.get("SECRET_KEY")
    created_at_str = env_vars.get("SECRET_KEY_CREATED_AT")
    rotation_days = int(os.environ.get("KEY_ROTATION_DAYS", 90))
    now = datetime.now(timezone.utc)

    needs_rotation = False
    if not current_key:
        needs_rotation = True  # First run
    elif created_at_str:
        try:
            created_at = datetime.fromisoformat(created_at_str)
            if (now - created_at).days >= rotation_days:
                needs_rotation = True
        except ValueError:
            needs_rotation = True  # Corrupt timestamp — regenerate

    if not needs_rotation:
        return

    new_key = secrets.token_hex(32)
    _update_env_file(env_path, {
        "SECRET_KEY_PREVIOUS": current_key or "",
        "SECRET_KEY": new_key,
        "SECRET_KEY_CREATED_AT": now.isoformat(),
    })


@lru_cache
def get_settings() -> Settings:
    """Get cached settings instance for dependency injection."""
    _ensure_and_rotate_secret_key()
    return Settings()

settings = get_settings()

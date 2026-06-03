from typing import AsyncIterator
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import settings
from app.db.database import init_db
from app.routers import analysis, auth, health, images, inference, notifications, projects, reports, settings as settings_router, video as video_router
from app.services.model_manager import ModelManager

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)


class SPAStaticFiles(StaticFiles):
    """Static files handler that falls back to index.html for unknown paths.

    The frontend is a client-side-routed single-page app, so requests for routes
    like ``/projects`` have no matching file on disk. Serving ``index.html`` for
    any 404 lets the React router handle the route. Real missing assets under
    ``/assets`` still surface as 404s from the browser's perspective because the
    returned index.html won't satisfy the script/style request.
    """

    async def get_response(self, path: str, scope):
        try:
            return await super().get_response(path, scope)
        except StarletteHTTPException as exc:
            if exc.status_code == 404:
                return await super().get_response("index.html", scope)
            raise


def ensure_directories() -> None:
    """
    Ensure all required directories exist.
    
    Creates directories for static files, uploads, and model cache if they don't exist.
    Logs an error if directory creation fails.
    """
    dirs = [
        settings.STATIC_DIR,
        settings.STATIC_DIR / "results",
        settings.UPLOAD_DIR,
        settings.UPLOAD_DIR / "videos",
        settings.MODEL_CACHE_DIR,
    ]
    for d in dirs:
        if not d.exists():
            try:
                d.mkdir(parents=True, exist_ok=True)
                logger.info(f"Created directory: {d}")
            except OSError as e:
                logger.error(f"Failed to create directory {d}: {e}")
                raise

@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """
    Lifespan context manager for the FastAPI application.
    
    Handles startup and shutdown events:
    - Startup: Initializes database, ensures directories, and sets up model manager.
    - Shutdown: Cleans up resources (e.g., unloads models).
    """
    # Startup
    logger.info("Starting up ReefScope API...")
    
    try:
        # Initialize database
        await init_db()
        logger.info("Database initialized successfully.")

        # Directories are ensured in create_app() before the /static mount.

        # Initialize model manager (does NOT load model yet)
        app.state.model_manager = ModelManager(
            cache_dir=settings.MODEL_CACHE_DIR,
            default_model_id=settings.DEFAULT_MODEL_ID,
        )
        logger.info("Model manager initialized.")
    except Exception as e:
        logger.critical(f"Failed to start up ReefScope API: {e}")
        raise

    yield
    # Shutdown: free GPU/CPU memory
    logger.info("Shutting down ReefScope API...")
    if hasattr(app.state, "model_manager"):
        app.state.model_manager.unload()
        logger.info("Model resources released.")


def create_app() -> FastAPI:
    """
    Factory function to create and configure the FastAPI application.
    """
    # Writable data dirs (static, uploads, model cache) must exist before the
    # StaticFiles mount below — starlette raises if the directory is missing.
    # In the packaged app these live in a fresh user data dir, so create them
    # here: create_app() runs at import, before the lifespan startup hook does.
    ensure_directories()

    app = FastAPI(
        title=settings.APP_NAME,
        version="0.1.0",
        lifespan=lifespan,
    )

    # CORS Configuration
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            f"http://localhost:{settings.FRONTEND_PORT}",
            f"http://127.0.0.1:{settings.FRONTEND_PORT}",
        ],
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Mount Static Files
    app.mount(
        "/static",
        StaticFiles(directory=str(settings.STATIC_DIR)),
        name="static",
    )

    # --- Router Registration ---

    # System & Health Check
    # Provides endpoints for monitoring API status and connectivity
    app.include_router(health.router, prefix="/api")

    # Authentication & Authorization
    # Handles user login, registration, and token management
    app.include_router(auth.router, prefix="/api/auth")

    # Settings
    # Handles user-specific settings like HF tokens
    app.include_router(settings_router.router, prefix="/api/settings")

    # Project & Data Management
    # Manages projects, image uploads, and dataset organization
    app.include_router(projects.router, prefix="/api/projects")
    app.include_router(images.router, prefix="/api")

    # Core Analysis & Inference
    # AI model inference and coral reef analysis logic
    app.include_router(inference.router, prefix="/api/inference")
    app.include_router(analysis.router, prefix="/api")

    # Reporting & Exports
    # Generates summaries and downloadable reports
    app.include_router(reports.router, prefix="/api")

    # Notifications
    # Environmental alert notifications generated during report creation
    app.include_router(notifications.router, prefix="/api")

    # Video Processing
    # Handles video upload, segmentation, and output download
    app.include_router(video_router.router, prefix="/api")

    # --- Frontend (packaged desktop app only) ---
    # When the built Vite bundle is shipped alongside the backend, serve it from
    # the same origin so the SPA and API share a host (no CORS needed). Mounted
    # last so it never shadows the /api or /static routes above. In dev this
    # directory doesn't exist and the mount is skipped (Vite serves the UI).
    frontend_dir = settings.BASE_DIR / "frontend"
    if frontend_dir.is_dir():
        app.mount(
            "/",
            SPAStaticFiles(directory=str(frontend_dir), html=True),
            name="frontend",
        )
        logger.info("Serving bundled frontend from %s", frontend_dir)

    return app

app = create_app()

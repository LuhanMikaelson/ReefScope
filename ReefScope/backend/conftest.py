"""
The conftest.py file serves as a centralized configuration and shared fixture repository 
for the pytest framework. Pytest automatically discovers this file and makes its fixtures 
available to any test module within the same directory or its subdirectories without 
needing explicit imports.
"""

import json
from typing import AsyncGenerator, Dict

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine

from app.db.database import Base, get_db
from app.db.models import Project, User
from app.services import auth_service


# ── Fresh in-memory database per test ────────────────────────────────────

@pytest.fixture
async def test_engine() -> AsyncGenerator[AsyncEngine, None]:
    """Create a fresh in-memory engine and initialize tables for each test."""
    engine = create_async_engine("sqlite+aiosqlite://", echo=False)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield engine
    await engine.dispose()


@pytest.fixture
def test_session_factory(test_engine: AsyncEngine) -> async_sessionmaker[AsyncSession]:
    """Session factory: each call provides a fresh session (mimics production get_db)."""
    return async_sessionmaker(
        test_engine, class_=AsyncSession, expire_on_commit=False
    )


@pytest.fixture
async def test_db(test_session_factory: async_sessionmaker[AsyncSession]) -> AsyncGenerator[AsyncSession, None]:
    """A single database session for seeding and querying data in fixtures."""
    async with test_session_factory() as session:
        yield session


# ── FastAPI test app ────────────────────────────────────────────────────

class _FakeModelManager:
    """Lightweight stand-in for ModelManager so inference/video routers can be
    mounted in tests without loading a real segmentation model. The heavy
    `segment_image` compute is mocked at the engine boundary in the tests
    themselves; this only needs to satisfy `app.state.model_manager` access."""

    def load_model(self, *args, **kwargs) -> None:
        return None

    def get_status(self) -> dict:
        return {
            "loaded": False,
            "model_id": None,
            "device": "cpu",
            "cache_dir": "/tmp/model-cache",
        }


@pytest.fixture
async def test_app(test_session_factory: async_sessionmaker[AsyncSession]) -> FastAPI:
    """FastAPI app instance where each request gets its own DB session (like production)."""
    from app.routers import (
        analysis,
        auth,
        health,
        images,
        inference,
        projects,
        reports,
        settings as settings_router,
        video as video_router,
    )

    app = FastAPI()
    app.include_router(health.router, prefix="/api")
    app.include_router(auth.router, prefix="/api/auth")
    app.include_router(settings_router.router, prefix="/api/settings")
    app.include_router(projects.router, prefix="/api/projects")
    app.include_router(images.router, prefix="/api")
    app.include_router(inference.router, prefix="/api/inference")
    app.include_router(analysis.router, prefix="/api")
    app.include_router(reports.router, prefix="/api")
    app.include_router(video_router.router, prefix="/api")

    # Inference/video routers read request.app.state.model_manager; provide a
    # no-op manager so endpoints are reachable without a real model on disk.
    app.state.model_manager = _FakeModelManager()

    async def override_get_db() -> AsyncGenerator[AsyncSession, None]:
        async with test_session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    return app


@pytest.fixture
async def client(test_app: FastAPI) -> AsyncGenerator[AsyncClient, None]:
    """httpx.AsyncClient bound to the test FastAPI app for API testing."""
    transport = ASGITransport(app=test_app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


# ── Pre-seeded data ─────────────────────────────────────────────────────

@pytest.fixture
async def test_user(test_db: AsyncSession) -> User:
    """Create and return a default test user."""
    user = User(
        username="testuser",
        email="test@example.com",
        password_hash=auth_service._hash_password("testpass123"),
        security_question="What is your pet name?",
        security_answer_hash=auth_service._hash_password("fluffy"),
    )
    test_db.add(user)
    try:
        await test_db.commit()
        await test_db.refresh(user)
    except Exception:
        await test_db.rollback()
        raise
    return user


@pytest.fixture
def auth_headers(test_user: User) -> Dict[str, str]:
    """Authorization headers with a valid Bearer token for test_user."""
    token = auth_service._create_token(test_user.id)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
async def test_project(test_db: AsyncSession, test_user: User) -> Project:
    """Create and return a test project owned by the default test_user."""
    project = Project(
        user_id=test_user.id,
        name="Test Reef Site",
        location=json.dumps({"type": "Point", "coordinates": [145.77, -16.92]}),
        ph=8.1,
        temperature=26.5,
    )
    test_db.add(project)
    try:
        await test_db.commit()
        await test_db.refresh(project)
    except Exception:
        await test_db.rollback()
        raise
    return project

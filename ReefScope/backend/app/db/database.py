"""
Database configuration and session management.

This module sets up the SQLAlchemy async engine, session maker, and base model
for the application. By centralizing the engine and session management, it cleanly 
decouples the database configuration from the business logic and routing layers.
It also provides dependency injection for database sessions.
"""
import logging
import asyncio
from typing import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase
from alembic import command
from alembic.config import Config

from app.config import settings

logger = logging.getLogger(__name__)

DATABASE_URL = f"sqlite+aiosqlite:///{settings.DB_PATH}" # The aiosqlite driver ensures that database operations do not block the asyncio event loop

engine = create_async_engine(DATABASE_URL, echo=False)
AsyncSessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


class Base(DeclarativeBase):
    """
    An empty class inheriting from DeclarativeBase. 
    All future application models (e.g., Users, Items) will inherit from this class 
    to be registered in the SQLAlchemy metadata.
    """
    pass


async def init_db() -> None:
    """
    Asynchronously initializes database and applies migrations.
    """
    alembic_ini_path = settings.BASE_DIR / "alembic.ini"
    alembic_cfg = Config(str(alembic_ini_path))
    # We must explicitly set the path to alembic folder, otherwise it looks in CWD
    alembic_cfg.set_main_option("script_location", str(settings.BASE_DIR / "alembic"))
    await asyncio.to_thread(command.upgrade, alembic_cfg, "head")
    logger.info("Database initialized and migrations applied at %s", settings.DB_PATH)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """
    FastAPI dependency that yields an async DB session. 
    Relies on the context manager to close the session afterward.
    
    Yields:
        AsyncSession: An asynchronous SQLAlchemy session.
        
    Raises:
        Exception: If a database error occurs during the session lifecycle.
    """
    async with AsyncSessionLocal() as session:
        try:
            yield session
        except Exception as e:
            logger.error("Database session error: %s", e)
            raise

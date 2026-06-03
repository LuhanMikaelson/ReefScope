from datetime import datetime, timezone

from sqlalchemy import select, update, delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Notification
from app.models.health import HealthAlert


async def replace_image_notifications(
    db: AsyncSession,
    user_id: str,
    project_id: str,
    project_name: str,
    image_id: str,
    alerts: list[HealthAlert],
) -> None:
    """Replace notifications for a specific image.

    Deletes any existing notifications tied to this image before inserting new
    ones, so re-analysing the same sample never creates duplicates.
    No-op (just deletes old ones) when alerts is empty.
    """
    stmt = delete(Notification).where(
        Notification.user_id == user_id,
        Notification.image_id == image_id,
    )
    await db.execute(stmt)
    await db.commit()
    if not alerts:
        return
    for alert in alerts:
        notif = Notification(
            user_id=user_id,
            project_id=project_id,
            project_name=project_name,
            image_id=image_id,
            alert_type=alert.type,
            level=alert.level,
            message=alert.message,
            value=alert.value,
            is_read=False,
            created_at=datetime.now(timezone.utc),
        )
        db.add(notif)
    await db.commit()


async def create_notifications(
    db: AsyncSession,
    user_id: str,
    project_id: str,
    project_name: str,
    alerts: list[HealthAlert],
    subproject_id: str | None = None,
    subproject_name: str | None = None,
) -> None:
    """Persist alerts as notifications. No-op if alerts list is empty."""
    if not alerts:
        return
    for alert in alerts:
        notif = Notification(
            user_id=user_id,
            project_id=project_id,
            project_name=project_name,
            subproject_id=subproject_id,
            subproject_name=subproject_name,
            alert_type=alert.type,
            level=alert.level,
            message=alert.message,
            value=alert.value,
            is_read=False,
            created_at=datetime.now(timezone.utc),
        )
        db.add(notif)
    await db.commit()


async def list_notifications(db: AsyncSession, user_id: str) -> list[Notification]:
    """Return all notifications for the user, unread first then by date descending."""
    stmt = (
        select(Notification)
        .where(Notification.user_id == user_id)
        .order_by(Notification.is_read.asc(), Notification.created_at.desc())
    )
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def mark_read(db: AsyncSession, user_id: str, notification_id: str) -> bool:
    """Mark a single notification as read. Returns False if not found."""
    stmt = (
        update(Notification)
        .where(Notification.id == notification_id, Notification.user_id == user_id)
        .values(is_read=True)
    )
    result = await db.execute(stmt)
    await db.commit()
    return result.rowcount > 0


async def mark_all_read(db: AsyncSession, user_id: str) -> None:
    """Mark all of a user's notifications as read."""
    stmt = (
        update(Notification)
        .where(Notification.user_id == user_id, Notification.is_read == False)  # noqa: E712
        .values(is_read=True)
    )
    await db.execute(stmt)
    await db.commit()


async def clear_all(db: AsyncSession, user_id: str) -> None:
    """Delete all notifications for the user."""
    stmt = delete(Notification).where(Notification.user_id == user_id)
    await db.execute(stmt)
    await db.commit()

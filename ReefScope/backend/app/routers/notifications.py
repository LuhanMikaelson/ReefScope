from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.models import User
from app.dependencies import get_current_user
from app.services import notification_service

router = APIRouter(tags=["notifications"])


class NotificationResponse(BaseModel):
    id: str
    project_id: str
    project_name: str
    image_id: str | None
    subproject_id: str | None
    subproject_name: str | None
    alert_type: str
    level: str
    message: str
    value: float
    is_read: bool
    created_at: str

    model_config = {"from_attributes": True}


@router.get("/notifications", response_model=list[NotificationResponse])
async def list_notifications(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all notifications for the current user (unread first)."""
    notifications = await notification_service.list_notifications(db, current_user.id)
    return [
        NotificationResponse(
            id=n.id,
            project_id=n.project_id,
            project_name=n.project_name,
            image_id=n.image_id,
            subproject_id=n.subproject_id,
            subproject_name=n.subproject_name,
            alert_type=n.alert_type,
            level=n.level,
            message=n.message,
            value=n.value,
            is_read=n.is_read,
            created_at=n.created_at.isoformat(),
        )
        for n in notifications
    ]


@router.patch("/notifications/{notification_id}/read", response_model=NotificationResponse)
async def mark_notification_read(
    notification_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Mark a single notification as read."""
    found = await notification_service.mark_read(db, current_user.id, notification_id)
    if not found:
        raise HTTPException(status_code=404, detail="Notification not found")
    notifications = await notification_service.list_notifications(db, current_user.id)
    notif = next((n for n in notifications if n.id == notification_id), None)
    if notif is None:
        raise HTTPException(status_code=404, detail="Notification not found")
    return NotificationResponse(
        id=notif.id,
        project_id=notif.project_id,
        project_name=notif.project_name,
        subproject_id=notif.subproject_id,
        subproject_name=notif.subproject_name,
        alert_type=notif.alert_type,
        level=notif.level,
        message=notif.message,
        value=notif.value,
        is_read=notif.is_read,
        created_at=notif.created_at.isoformat(),
    )


@router.patch("/notifications/read-all", status_code=204)
async def mark_all_read(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Mark all notifications as read."""
    await notification_service.mark_all_read(db, current_user.id)


@router.delete("/notifications", status_code=204)
async def clear_notifications(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete all notifications for the current user."""
    await notification_service.clear_all(db, current_user.id)

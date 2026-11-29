from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.api.utils import paginate
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import Notification, User
from app.schemas.common import Message, Page
from app.schemas.domain import NotificationOut

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("", response_model=Page[NotificationOut])
def list_notifications(user: User = Depends(get_current_user), db: Session = Depends(get_db), unread_only: bool = False,
                       page: int = Query(1, ge=1), page_size: int = Query(20, le=100)):
    stmt = select(Notification).where(Notification.user_id == user.id)
    if unread_only:
        stmt = stmt.where(Notification.read_at.is_(None))
    items, total = paginate(db, stmt.order_by(Notification.created_at.desc()), page, page_size)
    return Page(items=items, total=total, page=page, page_size=page_size)


@router.get("/unread-count")
def unread_count(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"count": db.scalar(select(func.count(Notification.id)).where(Notification.user_id == user.id, Notification.read_at.is_(None))) or 0}


@router.post("/{notification_id}/read", response_model=Message)
def mark_read(notification_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.execute(update(Notification).where(Notification.id == notification_id, Notification.user_id == user.id).values(read_at=datetime.now(UTC)))
    db.commit()
    return Message(message="ok")


@router.post("/read-all", response_model=Message)
def mark_all(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.execute(update(Notification).where(Notification.user_id == user.id, Notification.read_at.is_(None)).values(read_at=datetime.now(UTC)))
    db.commit()
    return Message(message="ok")

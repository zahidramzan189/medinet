from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Notification, PharmacyStaff, Role, User


def notify(db: Session, user_id: int, kind: str, title: str, body: str, link: str | None = None) -> Notification:
    n = Notification(user_id=user_id, kind=kind, title=title, body=body, link=link)
    db.add(n)
    return n


def notify_pharmacy(db: Session, pharmacy_id: int, kind: str, title: str, body: str, link: str | None = None) -> None:
    ids = db.scalars(
        select(PharmacyStaff.user_id).where(PharmacyStaff.pharmacy_id == pharmacy_id, PharmacyStaff.is_active.is_(True))
    ).all()
    for uid in ids:
        notify(db, uid, kind, title, body, link)


def notify_role(db: Session, role: str, kind: str, title: str, body: str, link: str | None = None) -> int:
    ids = db.scalars(select(User.id).join(Role).where(Role.name == role, User.deleted_at.is_(None))).all()
    for uid in ids:
        notify(db, uid, kind, title, body, link)
    return len(ids)

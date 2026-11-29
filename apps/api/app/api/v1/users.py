"""Customer-facing personal data: dashboard, favorites, history, feedback."""
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.models import (
    Complaint,
    Favorite,
    Medicine,
    Notification,
    Pharmacy,
    Reservation,
    Review,
    SearchHistory,
    User,
)
from app.models.base import ReservationStatus as RS
from app.models.base import RoleName
from app.schemas.common import Message
from app.schemas.domain import (
    ComplaintIn,
    ComplaintOut,
    FavoriteIn,
    MedicineOut,
    PharmacyOut,
    ReviewIn,
)

router = APIRouter(prefix="/users", tags=["users"])
Customer = Depends(require_roles(RoleName.CUSTOMER))


@router.get("/me/dashboard")
def dashboard(user: User = Customer, db: Session = Depends(get_db)):
    searches = db.scalar(select(func.count(SearchHistory.id)).where(SearchHistory.user_id == user.id)) or 0
    active = db.scalar(select(func.count(Reservation.id)).where(Reservation.customer_id == user.id, Reservation.status.in_([RS.PENDING, RS.CONFIRMED, RS.READY]))) or 0
    saved = db.scalar(select(func.count(Favorite.id)).where(Favorite.user_id == user.id, Favorite.pharmacy_id.is_not(None))) or 0
    unread = db.scalar(select(func.count(Notification.id)).where(Notification.user_id == user.id, Notification.read_at.is_(None))) or 0
    recent_s = db.scalars(select(SearchHistory).where(SearchHistory.user_id == user.id).order_by(SearchHistory.created_at.desc()).limit(5)).all()
    recent_r = db.scalars(select(Reservation).where(Reservation.customer_id == user.id).order_by(Reservation.updated_at.desc()).limit(5)).unique().all()
    activity = [{"type": "search", "label": f"Searched “{s.query}”", "at": s.created_at, "href": f"/customer/search/results?q={s.query}"} for s in recent_s]
    activity += [{"type": "reservation", "label": f"Reservation {r.code} · {r.status.replace('_', ' ')}", "at": r.updated_at, "href": f"/customer/reservations/{r.id}"} for r in recent_r]
    activity.sort(key=lambda a: a["at"], reverse=True)
    return {"total_searches": searches, "active_reservations": active, "saved_pharmacies": saved, "unread_notifications": unread, "recent_activity": activity[:8]}


@router.get("/me/favorites")
def favorites(user: User = Customer, db: Session = Depends(get_db)):
    favs = db.scalars(select(Favorite).where(Favorite.user_id == user.id).order_by(Favorite.created_at.desc())).all()
    med_ids = [f.medicine_id for f in favs if f.medicine_id]
    ph_ids = [f.pharmacy_id for f in favs if f.pharmacy_id]
    meds = db.scalars(select(Medicine).where(Medicine.id.in_(med_ids or [-1]))).unique().all()
    phs = db.scalars(select(Pharmacy).where(Pharmacy.id.in_(ph_ids or [-1]))).all()
    return {"medicines": [MedicineOut.model_validate(m) for m in meds], "pharmacies": [PharmacyOut.model_validate(p) for p in phs if p.is_approved]}


@router.post("/me/favorites", response_model=Message, status_code=201)
def add_favorite(data: FavoriteIn, user: User = Customer, db: Session = Depends(get_db)):
    if bool(data.medicine_id) == bool(data.pharmacy_id):
        raise HTTPException(400, "Provide exactly one of medicine_id or pharmacy_id")
    if data.medicine_id and not db.get(Medicine, data.medicine_id):
        raise HTTPException(404, "Medicine not found")
    if data.pharmacy_id and not db.get(Pharmacy, data.pharmacy_id):
        raise HTTPException(404, "Pharmacy not found")
    db.add(Favorite(user_id=user.id, medicine_id=data.medicine_id, pharmacy_id=data.pharmacy_id))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
    return Message(message="Saved")


@router.delete("/me/favorites", response_model=Message)
def remove_favorite(medicine_id: int | None = None, pharmacy_id: int | None = None, user: User = Customer, db: Session = Depends(get_db)):
    stmt = delete(Favorite).where(Favorite.user_id == user.id)
    stmt = stmt.where(Favorite.medicine_id == medicine_id) if medicine_id else stmt.where(Favorite.pharmacy_id == pharmacy_id)
    db.execute(stmt)
    db.commit()
    return Message(message="Removed")


@router.get("/me/search-history")
def search_history(user: User = Customer, db: Session = Depends(get_db), limit: int = Query(50, le=200)):
    rows = db.scalars(select(SearchHistory).where(SearchHistory.user_id == user.id).order_by(SearchHistory.created_at.desc()).limit(limit)).all()
    return [{"id": r.id, "query": r.query, "results_count": r.results_count, "matched_medicine_id": r.matched_medicine_id, "created_at": r.created_at} for r in rows]


@router.delete("/me/search-history", response_model=Message)
def clear_history(user: User = Customer, db: Session = Depends(get_db)):
    db.execute(delete(SearchHistory).where(SearchHistory.user_id == user.id))
    db.commit()
    return Message(message="History cleared")


@router.post("/me/complaints", response_model=ComplaintOut, status_code=201)
def create_complaint(data: ComplaintIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if data.reservation_id:
        r = db.get(Reservation, data.reservation_id)
        if r is None or r.customer_id != user.id:
            raise HTTPException(404, "Reservation not found")
    c = Complaint(user_id=user.id, **data.model_dump())
    db.add(c)
    from app.services.notifications import notify_role
    notify_role(db, RoleName.ADMIN, "complaint", "New support ticket", data.subject, "/admin/complaints")
    db.commit()
    return c


@router.get("/me/complaints", response_model=list[ComplaintOut])
def my_complaints(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(Complaint).where(Complaint.user_id == user.id).order_by(Complaint.created_at.desc())).all()


@router.post("/me/reviews", response_model=Message, status_code=201)
def review(data: ReviewIn, user: User = Customer, db: Session = Depends(get_db)):
    r = db.get(Reservation, data.reservation_id)
    if r is None or r.customer_id != user.id or r.status != RS.COLLECTED:
        raise HTTPException(400, "You can review a pharmacy after collecting a reservation")
    db.add(Review(user_id=user.id, pharmacy_id=r.pharmacy_id, reservation_id=r.id, rating=data.rating, comment=data.comment))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Already reviewed")
    return Message(message="Thanks for your feedback")


@router.delete("/me", response_model=Message)
def deactivate(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    from datetime import UTC, datetime
    user.status = "deactivated"
    user.deleted_at = datetime.now(UTC)
    db.commit()
    return Message(message="Account deactivated")


class ContactIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    subject: str = Field(min_length=3, max_length=200)
    message: str = Field(min_length=10, max_length=5000)


@router.post("/contact", response_model=Message, status_code=202)
def contact(data: ContactIn, request: Request, db: Session = Depends(get_db)):
    """Public contact form: rate-limited, forwarded to the support inbox and recorded in the audit log."""
    from app.core import rate_limit
    from app.core.config import settings
    from app.services.audit import audit
    from app.services.email import queue_email
    ip = request.client.host if request.client else "unknown"
    if rate_limit.is_limited(f"rl:contact:{ip}", 5, 3600):
        raise HTTPException(429, "Too many messages — please try later")
    queue_email(settings.SUPPORT_EMAIL, f"[Contact] {data.subject}", f"From: {data.name} <{data.email}>\n\n{data.message}")
    audit(db, None, "public.contact", "contact", None, {"email": data.email, "subject": data.subject}, ip)
    db.commit()
    return Message(message="Thanks — our team will reply by email.")

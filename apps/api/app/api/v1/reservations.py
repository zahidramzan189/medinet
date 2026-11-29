from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.utils import paginate, reservation_out, save_upload
from app.core.database import get_db
from app.core.deps import get_current_user, get_staff_pharmacy, require_roles
from app.models import Reservation, User
from app.models.base import ReservationStatus as RS
from app.models.base import RoleName
from app.schemas.common import Page
from app.schemas.domain import ReservationAction, ReservationCreate, ReservationOut
from app.services import reservation_service
from app.services.audit import audit

router = APIRouter(prefix="/reservations", tags=["reservations"])
Customer = Depends(require_roles(RoleName.CUSTOMER))
Pharmacist = Depends(require_roles(RoleName.PHARMACIST))


def _load_for(db: Session, user: User, rid: int) -> tuple[Reservation, bool]:
    r = db.get(Reservation, rid)
    if r is None:
        raise HTTPException(404, "Reservation not found")
    if user.role_name == RoleName.CUSTOMER and r.customer_id == user.id:
        return r, False
    if user.role_name == RoleName.PHARMACIST:
        get_staff_pharmacy(db, user, r.pharmacy_id)
        return r, True
    if user.role_name == RoleName.ADMIN:
        return r, False
    raise HTTPException(404, "Reservation not found")


@router.post("", response_model=ReservationOut, status_code=201)
def create(data: ReservationCreate, user: User = Customer, db: Session = Depends(get_db)):
    return reservation_out(db, reservation_service.create(db, user, data))


@router.get("/mine", response_model=Page[ReservationOut])
def mine(user: User = Customer, db: Session = Depends(get_db), status: str | None = None, active: bool | None = None,
         page: int = Query(1, ge=1), page_size: int = Query(20, le=100)):
    stmt = select(Reservation).where(Reservation.customer_id == user.id)
    if status:
        stmt = stmt.where(Reservation.status == status)
    if active:
        stmt = stmt.where(Reservation.status.in_([RS.PENDING, RS.CONFIRMED, RS.READY]))
    items, total = paginate(db, stmt.order_by(Reservation.created_at.desc()), page, page_size)
    return Page(items=[reservation_out(db, r) for r in items], total=total, page=page, page_size=page_size)


@router.get("/pharmacy", response_model=Page[ReservationOut])
def pharmacy_queue(user: User = Pharmacist, db: Session = Depends(get_db), status: str | None = None,
                   page: int = Query(1, ge=1), page_size: int = Query(20, le=100)):
    p = get_staff_pharmacy(db, user, need="reservations")
    stmt = select(Reservation).where(Reservation.pharmacy_id == p.id)
    if status:
        stmt = stmt.where(Reservation.status == status)
    items, total = paginate(db, stmt.order_by(Reservation.created_at.desc()), page, page_size)
    return Page(items=[reservation_out(db, r) for r in items], total=total, page=page, page_size=page_size)


@router.get("/{reservation_id}", response_model=ReservationOut)
def get_one(reservation_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    r, _ = _load_for(db, user, reservation_id)
    return reservation_out(db, r)


@router.post("/{reservation_id}/actions", response_model=ReservationOut)
def act(reservation_id: int, data: ReservationAction, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    r, as_pharmacy = _load_for(db, user, reservation_id)
    if user.role_name == RoleName.ADMIN:
        raise HTTPException(403, "Administrators monitor reservations but do not process them")
    if as_pharmacy:
        get_staff_pharmacy(db, user, r.pharmacy_id, need="reservations")
    r = reservation_service.transition(db, reservation_id, data.action, user, data.note, as_pharmacy=as_pharmacy)
    return reservation_out(db, r)


@router.post("/{reservation_id}/prescription", response_model=ReservationOut)
async def upload_prescription(reservation_id: int, file: UploadFile = File(...), user: User = Customer, db: Session = Depends(get_db)):
    r, _ = _load_for(db, user, reservation_id)
    if r.status in RS.TERMINAL:
        raise HTTPException(409, "Reservation is closed")
    meta = await save_upload(file, f"prescriptions/{r.customer_id}")
    r.prescription_file = meta["path"]
    r.prescription_verified_at = None
    r.prescription_verified_by_id = None
    audit(db, user.id, "reservation.prescription_upload", "reservation", r.id)
    db.commit()
    return reservation_out(db, r)


@router.get("/{reservation_id}/prescription")
def get_prescription(reservation_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    r, _ = _load_for(db, user, reservation_id)
    if not r.prescription_file:
        raise HTTPException(404, "No prescription uploaded")
    return FileResponse(r.prescription_file)

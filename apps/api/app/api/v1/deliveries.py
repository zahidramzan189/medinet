from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, get_staff_pharmacy, require_roles
from app.models import DeliveryAssignment, Reservation, Role, User
from app.models.base import DeliveryStatus as DS
from app.models.base import ReservationStatus as RS
from app.models.base import RoleName
from app.schemas.domain import DeliveryAssign, DeliveryOut, DeliveryStatusUpdate
from app.services.audit import audit
from app.services.notifications import notify, notify_pharmacy

router = APIRouter(prefix="/deliveries", tags=["deliveries"])
Courier = Depends(require_roles(RoleName.DELIVERY))
FLOW = {DS.ASSIGNED: {DS.PICKED_UP, DS.FAILED}, DS.PICKED_UP: {DS.IN_TRANSIT, DS.DELIVERED, DS.FAILED}, DS.IN_TRANSIT: {DS.DELIVERED, DS.FAILED}}


def _out(db: Session, d: DeliveryAssignment) -> DeliveryOut:
    o = DeliveryOut.model_validate(d)
    r = db.get(Reservation, d.reservation_id)
    if r:
        o.reservation_code, o.pharmacy_name, o.pharmacy_address = r.code, r.pharmacy.name, f"{r.pharmacy.address_line}, {r.pharmacy.city}"
        c = db.get(User, r.customer_id)
        o.customer_name = c.full_name if c else None
    return o


@router.get("/couriers")
def couriers(user: User = Depends(require_roles(RoleName.ADMIN, RoleName.PHARMACIST)), db: Session = Depends(get_db)):
    rows = db.scalars(select(User).join(Role).where(Role.name == RoleName.DELIVERY, User.status == "active", User.deleted_at.is_(None))).all()
    return [{"id": u.id, "full_name": u.full_name, "phone": u.phone} for u in rows]


@router.post("", response_model=DeliveryOut, status_code=201)
def assign(data: DeliveryAssign, user: User = Depends(require_roles(RoleName.ADMIN, RoleName.PHARMACIST)), db: Session = Depends(get_db)):
    r = db.get(Reservation, data.reservation_id)
    if r is None or r.fulfilment != "delivery":
        raise HTTPException(400, "Reservation is not a delivery order")
    if user.role_name == RoleName.PHARMACIST:
        get_staff_pharmacy(db, user, r.pharmacy_id, need="reservations")
    if r.status != RS.READY:
        raise HTTPException(409, "Reservation must be ready before dispatch")
    if r.requires_prescription and not r.prescription_verified_at:
        raise HTTPException(409, "Prescription must be verified before dispatch")
    courier = db.get(User, data.courier_id)
    if courier is None or courier.role_name != RoleName.DELIVERY:
        raise HTTPException(400, "Invalid courier")
    d = DeliveryAssignment(reservation_id=r.id, courier_id=courier.id, assigned_by_id=user.id, dropoff_address=r.delivery_address or "", notes=data.notes)
    db.add(d)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Delivery already assigned")
    notify(db, courier.id, "delivery", "New delivery assigned", f"Pick up {r.code} at {r.pharmacy.name}.", f"/delivery/deliveries/{d.id}")
    audit(db, user.id, "delivery.assign", "delivery", d.id, {"reservation": r.id, "courier": courier.id})
    db.commit()
    return _out(db, d)


@router.get("/mine", response_model=list[DeliveryOut])
def mine(user: User = Courier, db: Session = Depends(get_db), history: bool = False, limit: int = Query(100, le=500)):
    stmt = select(DeliveryAssignment).where(DeliveryAssignment.courier_id == user.id)
    terminal = [DS.DELIVERED, DS.FAILED]
    stmt = stmt.where(DeliveryAssignment.status.in_(terminal)) if history else stmt.where(DeliveryAssignment.status.notin_(terminal))
    return [_out(db, d) for d in db.scalars(stmt.order_by(DeliveryAssignment.created_at.desc()).limit(limit)).all()]


@router.get("/mine/stats")
def stats(user: User = Courier, db: Session = Depends(get_db)):
    rows = db.scalars(select(DeliveryAssignment).where(DeliveryAssignment.courier_id == user.id)).all()
    today = datetime.now(UTC).date()
    return {"active": sum(1 for d in rows if d.status not in (DS.DELIVERED, DS.FAILED)),
            "delivered_today": sum(1 for d in rows if d.status == DS.DELIVERED and d.delivered_at and d.delivered_at.date() == today),
            "delivered_total": sum(1 for d in rows if d.status == DS.DELIVERED), "failed_total": sum(1 for d in rows if d.status == DS.FAILED)}


@router.get("/{delivery_id}", response_model=DeliveryOut)
def get_one(delivery_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    d = db.get(DeliveryAssignment, delivery_id)
    if d is None or (user.role_name == RoleName.DELIVERY and d.courier_id != user.id) or user.role_name not in (RoleName.DELIVERY, RoleName.ADMIN):
        raise HTTPException(404, "Delivery not found")
    return _out(db, d)


@router.post("/{delivery_id}/status", response_model=DeliveryOut)
def update_status(delivery_id: int, data: DeliveryStatusUpdate, user: User = Courier, db: Session = Depends(get_db)):
    d = db.scalar(select(DeliveryAssignment).where(DeliveryAssignment.id == delivery_id).with_for_update().execution_options(populate_existing=True).execution_options(populate_existing=True))
    if d is None or d.courier_id != user.id:
        raise HTTPException(404, "Delivery not found")
    if data.status not in FLOW.get(d.status, set()):
        raise HTTPException(409, f"Cannot move from {d.status} to {data.status}")
    if data.status == DS.FAILED and not data.failure_reason:
        raise HTTPException(400, "Give a reason for the failed delivery")
    d.status = data.status
    now = datetime.now(UTC)
    if data.status == DS.PICKED_UP:
        d.picked_up_at = now
    r = db.get(Reservation, d.reservation_id)
    if data.status == DS.DELIVERED:
        d.delivered_at = now
        notify(db, r.customer_id, "delivery", "Delivered", f"{r.code} was delivered. The pharmacy will mark it collected.", f"/customer/reservations/{r.id}")
        notify_pharmacy(db, r.pharmacy_id, "delivery", "Delivery completed", f"{r.code} delivered — mark as collected to update stock.", f"/pharmacy/reservations/{r.id}")
    if data.status == DS.FAILED:
        d.failure_reason = data.failure_reason
        notify_pharmacy(db, r.pharmacy_id, "delivery", "Delivery failed", f"{r.code}: {data.failure_reason}", f"/pharmacy/reservations/{r.id}")
    if data.status == DS.IN_TRANSIT:
        notify(db, r.customer_id, "delivery", "On the way", f"{r.code} is on its way.", f"/customer/reservations/{r.id}/track")
    audit(db, user.id, f"delivery.{data.status}", "delivery", d.id)
    db.commit()
    return _out(db, d)

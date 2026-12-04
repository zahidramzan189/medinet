"""Reservation workflow with transactional stock holds.

Concurrency: every operation that changes held stock locks the affected pharmacy_inventory
rows with SELECT ... FOR UPDATE, always in ascending id order (deadlock-free). The DB
CHECK constraint reserved_quantity <= quantity_on_hand is a second line of defence.
"""
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import (
    Pharmacy,
    PharmacyInventory,
    Reservation,
    ReservationEvent,
    ReservationItem,
    SystemSetting,
    User,
)
from app.models.base import ReservationStatus as RS
from app.models.base import StockReason
from app.schemas.domain import ReservationCreate
from app.services import inventory_service
from app.services.audit import audit
from app.services.notifications import notify, notify_pharmacy

TRANSITIONS = {
    "confirm": ({RS.PENDING}, RS.CONFIRMED),
    "reject": ({RS.PENDING}, RS.REJECTED),
    "ready": ({RS.CONFIRMED}, RS.READY),
    "collect": ({RS.READY}, RS.COLLECTED),
    "cancel": ({RS.PENDING, RS.CONFIRMED, RS.READY}, RS.CANCELLED),
}


def _now():
    return datetime.now(UTC)


def hold_hours(db: Session) -> int:
    """Admin-configurable in System Settings; falls back to the environment default."""
    s = db.get(SystemSetting, "reservation_hold_hours")
    try:
        return int(s.value["v"]) if s else settings.RESERVATION_HOLD_HOURS
    except (KeyError, TypeError, ValueError):
        return settings.RESERVATION_HOLD_HOURS


def _code() -> str:
    return "MN-" + secrets.token_hex(4).upper()


def _event(db, r: Reservation, from_s, to_s, actor_id, note=None):
    db.add(ReservationEvent(reservation_id=r.id, from_status=from_s, to_status=to_s, actor_id=actor_id, note=note, created_at=_now()))


def _lock_items(db: Session, r: Reservation) -> dict[int, PharmacyInventory]:
    ids = sorted({i.inventory_id for i in r.items})
    rows = db.scalars(select(PharmacyInventory).where(PharmacyInventory.id.in_(ids)).order_by(PharmacyInventory.id).with_for_update(of=PharmacyInventory).execution_options(populate_existing=True).execution_options(populate_existing=True)).all()
    return {inv.id: inv for inv in rows}


def create(db: Session, customer: User, data: ReservationCreate) -> Reservation:
    if not customer.email_verified:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Verify your email before making reservations")
    pharmacy = db.get(Pharmacy, data.pharmacy_id)
    if pharmacy is None or not pharmacy.is_approved:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Pharmacy is not available for reservations")
    if data.fulfilment == "delivery" and (not pharmacy.offers_delivery or not data.delivery_address):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Delivery not available or address missing")
    open_count = db.scalar(select(func.count(Reservation.id)).where(Reservation.customer_id == customer.id, Reservation.status.in_([RS.PENDING, RS.CONFIRMED, RS.READY])))
    if open_count and open_count >= 10:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Too many open reservations")

    merged: dict[int, int] = {}
    for it in data.items:
        merged[it.inventory_id] = merged.get(it.inventory_id, 0) + it.quantity
    invs = db.scalars(select(PharmacyInventory).where(PharmacyInventory.id.in_(sorted(merged))).order_by(PharmacyInventory.id).with_for_update(of=PharmacyInventory).execution_options(populate_existing=True).execution_options(populate_existing=True)).all()
    if len(invs) != len(merged):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "One or more items not found")

    r = Reservation(code=_code(), customer_id=customer.id, pharmacy_id=pharmacy.id, status=RS.PENDING, fulfilment=data.fulfilment,
                    delivery_address=data.delivery_address, customer_note=data.customer_note,
                    expires_at=_now() + timedelta(hours=hold_hours(db)))
    total = 0.0
    for inv in invs:
        qty = merged[inv.id]
        if inv.pharmacy_id != pharmacy.id or not inv.is_published:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Item does not belong to this pharmacy")
        if inv.available_quantity < qty:
            raise HTTPException(status.HTTP_409_CONFLICT, f"Only {inv.available_quantity} units of {inv.medicine.brand_name} available")
        if inv.medicine.requires_prescription:
            r.requires_prescription = True
        name = f"{inv.medicine.brand_name} {inv.medicine.strength} {inv.medicine.dosage_form}"
        r.items.append(ReservationItem(inventory_id=inv.id, medicine_id=inv.medicine_id, quantity=qty, unit_price=inv.price, medicine_name=name))
        total += float(inv.price) * qty
    r.total_amount = round(total, 2)
    db.add(r)
    db.flush()
    _event(db, r, None, RS.PENDING, customer.id, "Reservation requested")
    notify_pharmacy(db, pharmacy.id, "reservation", "New reservation request", f"{r.code}: {len(r.items)} item(s) from {customer.full_name}.", f"/pharmacy/reservations/{r.id}")
    audit(db, customer.id, "reservation.create", "reservation", r.id, {"pharmacy_id": pharmacy.id, "total": r.total_amount})
    db.commit()
    return r


def transition(db: Session, reservation_id: int, action: str, actor: User, note: str | None = None, *, as_pharmacy: bool) -> Reservation:
    r = db.scalar(select(Reservation).where(Reservation.id == reservation_id).with_for_update(of=Reservation).execution_options(populate_existing=True).execution_options(populate_existing=True))
    if r is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Reservation not found")

    if action == "verify_prescription":
        if not as_pharmacy:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Only pharmacists verify prescriptions")
        if not r.requires_prescription:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "No prescription required")
        r.prescription_verified_by_id, r.prescription_verified_at = actor.id, _now()
        _event(db, r, r.status, r.status, actor.id, note or "Prescription verified by pharmacist")
        audit(db, actor.id, "reservation.prescription_verified", "reservation", r.id)
        db.commit()
        return r

    if action not in TRANSITIONS:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Unknown action")
    allowed_from, to = TRANSITIONS[action]
    if not as_pharmacy and action != "cancel":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Customers may only cancel")
    if r.status not in allowed_from:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Cannot {action} a reservation that is {r.status}")

    prev = r.status
    invs = _lock_items(db, r)
    if action == "confirm":
        for it in r.items:
            inv = invs[it.inventory_id]
            if inv.available_quantity < it.quantity:
                raise HTTPException(status.HTTP_409_CONFLICT, f"Insufficient stock for {it.medicine_name}: {inv.available_quantity} available")
        for it in r.items:
            invs[it.inventory_id].reserved_quantity += it.quantity
        r.confirmed_at = _now()
        r.expires_at = _now() + timedelta(hours=hold_hours(db))
    elif action == "collect":
        if r.requires_prescription and r.prescription_verified_at is None:
            raise HTTPException(status.HTTP_409_CONFLICT, "Pharmacist must verify the prescription before handing over")
        for it in r.items:
            inv = invs[it.inventory_id]
            inv.reserved_quantity -= it.quantity
            inventory_service.deduct_fefo(db, inv, it.quantity, actor.id, StockReason.RESERVATION_COLLECTED, reservation_id=r.id)
        r.collected_at = _now()
    elif action == "ready":
        r.ready_at = _now()
    elif action == "cancel":
        if prev in RS.HOLDING:
            for it in r.items:
                invs[it.inventory_id].reserved_quantity = max(0, invs[it.inventory_id].reserved_quantity - it.quantity)
        r.cancelled_at = _now()

    r.status = to
    r.processed_by_id = actor.id if as_pharmacy else r.processed_by_id
    if as_pharmacy and note:
        r.pharmacist_note = note
    _event(db, r, prev, to, actor.id, note)
    messages = {
        RS.CONFIRMED: ("Reservation confirmed", f"{r.code} is confirmed. Units are held for you until {r.expires_at:%d %b %H:%M}."),
        RS.REJECTED: ("Reservation rejected", f"{r.pharmacy.name} could not accept {r.code}." + (f" Note: {note}" if note else "")),
        RS.READY: ("Ready for collection", f"{r.code} is ready at {r.pharmacy.name}."),
        RS.COLLECTED: ("Collected", f"Thanks for collecting {r.code}. You can rate the pharmacy now."),
    }
    if to in messages:
        notify(db, r.customer_id, "reservation", *messages[to], f"/customer/reservations/{r.id}")
    if to == RS.CANCELLED and not as_pharmacy:
        notify_pharmacy(db, r.pharmacy_id, "reservation", "Reservation cancelled", f"{r.code} was cancelled by the customer.", f"/pharmacy/reservations/{r.id}")
    audit(db, actor.id, f"reservation.{action}", "reservation", r.id, {"from": prev, "to": to})
    db.commit()
    return r


def expire_due(db: Session) -> int:
    """Expire pending and held reservations past expires_at, releasing held stock."""
    due = db.scalars(select(Reservation.id).where(Reservation.status.in_([RS.PENDING, RS.CONFIRMED, RS.READY]), Reservation.expires_at < _now())).all()
    n = 0
    for rid in due:
        r = db.scalar(select(Reservation).where(Reservation.id == rid).with_for_update(of=Reservation, skip_locked=True).execution_options(populate_existing=True).execution_options(populate_existing=True))
        if r is None or r.status in RS.TERMINAL:
            continue
        prev = r.status
        if prev in RS.HOLDING:
            invs = _lock_items(db, r)
            for it in r.items:
                invs[it.inventory_id].reserved_quantity = max(0, invs[it.inventory_id].reserved_quantity - it.quantity)
        r.status = RS.EXPIRED
        _event(db, r, prev, RS.EXPIRED, None, "Hold window elapsed; stock released")
        notify(db, r.customer_id, "reservation", "Reservation expired", f"{r.code} expired and the held stock was released.", f"/customer/reservations/{r.id}")
        db.commit()
        n += 1
    return n
"""Inventory: batches, adjustments, FEFO deduction, expiry handling. Every change writes a ledger row."""
from datetime import UTC, date, datetime

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import (
    Medicine,
    MedicineBatch,
    Pharmacy,
    PharmacyInventory,
    StockTransaction,
)
from app.models.base import StockReason
from app.schemas.domain import BatchIn, InventoryCreate, StockAdjustment
from app.services.audit import audit


def _now():
    return datetime.now(UTC)


def lock_inventory(db: Session, inventory_id: int) -> PharmacyInventory:
    inv = db.scalar(select(PharmacyInventory).where(PharmacyInventory.id == inventory_id).with_for_update(of=PharmacyInventory).execution_options(populate_existing=True).execution_options(populate_existing=True))
    if inv is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Inventory item not found")
    return inv


def sellable_quantity(db: Session, inventory_id: int, today: date | None = None) -> int:
    today = today or date.today()
    return int(db.scalar(select(func.coalesce(func.sum(MedicineBatch.quantity), 0)).where(
        MedicineBatch.inventory_id == inventory_id, MedicineBatch.expiry_date > today)) or 0)


def _record(db, inv: PharmacyInventory, user_id, prev: int, new: int, reason: str, batch_id=None, reservation_id=None, note=None):
    db.add(StockTransaction(user_id=user_id, pharmacy_id=inv.pharmacy_id, medicine_id=inv.medicine_id, inventory_id=inv.id,
                            batch_id=batch_id, reservation_id=reservation_id, previous_quantity=prev, new_quantity=new,
                            change=new - prev, reason=reason, note=note))


def _sync(db: Session, inv: PharmacyInventory) -> None:
    db.flush()
    inv.quantity_on_hand = sellable_quantity(db, inv.id)
    if inv.reserved_quantity > inv.quantity_on_hand:
        raise HTTPException(status.HTTP_409_CONFLICT, "Change would leave reserved units without stock")
    inv.last_stock_update_at = _now()


def create_inventory(db: Session, pharmacy: Pharmacy, data: InventoryCreate, user_id: int) -> PharmacyInventory:
    med = db.get(Medicine, data.medicine_id)
    if med is None or med.deleted_at is not None or not med.is_verified:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Medicine must be a verified catalog entry")
    inv = PharmacyInventory(pharmacy_id=pharmacy.id, medicine_id=med.id, price=data.price,
                            low_stock_threshold=data.low_stock_threshold, is_published=data.is_published)
    db.add(inv)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "This medicine is already in your inventory — add a batch instead")
    add_batch(db, inv, data.initial_batch, user_id, reason=StockReason.INITIAL, commit=False)
    audit(db, user_id, "inventory.create", "pharmacy_inventory", inv.id, {"medicine_id": med.id})
    db.commit()
    return inv


def add_batch(db: Session, inv: PharmacyInventory, data: BatchIn, user_id: int, reason: str = StockReason.PURCHASE, commit: bool = True) -> MedicineBatch:
    if data.manufacture_date and data.manufacture_date >= data.expiry_date:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Manufacture date must be before the expiry date")
    inv = lock_inventory(db, inv.id)
    prev = inv.quantity_on_hand
    batch = MedicineBatch(inventory_id=inv.id, batch_number=data.batch_number.strip().upper(), manufacture_date=data.manufacture_date,
                          expiry_date=data.expiry_date, quantity=data.quantity, cost_price=data.cost_price, supplier=data.supplier)
    db.add(batch)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Batch number already exists for this medicine")
    _sync(db, inv)
    _record(db, inv, user_id, prev, inv.quantity_on_hand, reason, batch_id=batch.id, note=f"Batch {batch.batch_number} received")
    if commit:
        db.commit()
    return batch


def adjust(db: Session, inventory_id: int, data: StockAdjustment, user_id: int) -> PharmacyInventory:
    inv = lock_inventory(db, inventory_id)
    batch = db.scalar(select(MedicineBatch).where(MedicineBatch.id == data.batch_id, MedicineBatch.inventory_id == inv.id).with_for_update().execution_options(populate_existing=True).execution_options(populate_existing=True))
    if batch is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Batch not found for this inventory item")
    if data.change > 0 and batch.expiry_date <= date.today():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Cannot add stock to an expired batch")
    if batch.quantity + data.change < 0:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Batch only has {batch.quantity} units")
    prev = inv.quantity_on_hand
    batch.quantity += data.change
    _sync(db, inv)
    _record(db, inv, user_id, prev, inv.quantity_on_hand, data.reason, batch_id=batch.id, note=data.note)
    audit(db, user_id, "inventory.adjust", "pharmacy_inventory", inv.id, {"batch": batch.batch_number, "change": data.change, "reason": data.reason})
    db.commit()
    return inv


def deduct_fefo(db: Session, inv: PharmacyInventory, qty: int, user_id: int | None, reason: str, reservation_id: int | None = None) -> None:
    """Deduct units first-expiry-first-out from non-expired batches. Caller holds the inventory lock."""
    batches = db.scalars(select(MedicineBatch).where(MedicineBatch.inventory_id == inv.id, MedicineBatch.expiry_date > date.today(),
                                                     MedicineBatch.quantity > 0).order_by(MedicineBatch.expiry_date, MedicineBatch.id).with_for_update().execution_options(populate_existing=True).execution_options(populate_existing=True)).all()
    remaining = qty
    for b in batches:
        if remaining == 0:
            break
        take = min(b.quantity, remaining)
        prev = sellable_quantity(db, inv.id)
        b.quantity -= take
        remaining -= take
        db.flush()
        _record(db, inv, user_id, prev, prev - take, reason, batch_id=b.id, reservation_id=reservation_id)
    if remaining:
        raise HTTPException(status.HTTP_409_CONFLICT, "Insufficient non-expired stock")
    inv.quantity_on_hand = sellable_quantity(db, inv.id)
    inv.last_stock_update_at = _now()


def process_expired_batches(db: Session) -> int:
    """Zero out expired batches and resync inventory. Runs daily in the worker."""
    today = date.today()
    expired = db.scalars(select(MedicineBatch).where(MedicineBatch.expiry_date <= today, MedicineBatch.quantity > 0)).all()
    touched = 0
    for b in expired:
        inv = lock_inventory(db, b.inventory_id)
        prev_total = inv.quantity_on_hand
        qty = b.quantity
        b.quantity = 0
        db.flush()
        new_total = sellable_quantity(db, inv.id)
        # Expired units can no longer back reservations — clamp holds; reservation job notifies affected customers.
        inv.reserved_quantity = min(inv.reserved_quantity, new_total)
        inv.quantity_on_hand = new_total
        inv.last_stock_update_at = _now()
        _record(db, inv, None, prev_total, new_total, StockReason.EXPIRED, batch_id=b.id, note=f"Batch {b.batch_number}: {qty} expired units removed")
        touched += 1
    db.commit()
    return touched
from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.utils import inventory_out, paginate
from app.core.database import get_db
from app.core.deps import get_staff_pharmacy, require_roles
from app.models import MedicineBatch, PharmacyInventory, StockTransaction, User
from app.models.base import RoleName
from app.schemas.common import Page
from app.schemas.domain import (
    BatchIn,
    BatchOut,
    InventoryCreate,
    InventoryOut,
    InventoryUpdate,
    StockAdjustment,
    StockTransactionOut,
)
from app.services import inventory_service
from app.services.audit import audit

router = APIRouter(prefix="/inventory", tags=["inventory"])
Pharmacist = Depends(require_roles(RoleName.PHARMACIST))


def _own(db: Session, user: User, inventory_id: int, need: str | None = None) -> PharmacyInventory:
    p = get_staff_pharmacy(db, user, need=need)
    inv = db.get(PharmacyInventory, inventory_id)
    if inv is None or inv.pharmacy_id != p.id:
        raise HTTPException(404, "Inventory item not found")
    return inv


@router.get("", response_model=Page[InventoryOut])
def list_inventory(user: User = Pharmacist, db: Session = Depends(get_db), q: str | None = None,
                   status: str | None = Query(None, pattern="^(in_stock|low_stock|out_of_stock|expiring)$"),
                   with_batches: bool = False, page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100)):
    p = get_staff_pharmacy(db, user)
    rows = db.scalars(select(PharmacyInventory).where(PharmacyInventory.pharmacy_id == p.id)).unique().all()
    if q:
        ql = q.lower()
        rows = [r for r in rows if ql in r.medicine.brand_name.lower() or ql in r.medicine.generic_name.lower()]
    out = [inventory_out(r, with_batches=with_batches) for r in rows]
    if status == "expiring":
        soon = date.today() + timedelta(days=60)
        out = [o for o in out if o.nearest_expiry and o.nearest_expiry <= soon]
    elif status:
        out = [o for o in out if o.stock_status == status]
    out.sort(key=lambda o: o.medicine.brand_name)
    total = len(out)
    return Page(items=out[(page - 1) * page_size: page * page_size], total=total, page=page, page_size=page_size)


@router.post("", response_model=InventoryOut, status_code=201)
def create_item(data: InventoryCreate, user: User = Pharmacist, db: Session = Depends(get_db)):
    p = get_staff_pharmacy(db, user, need="inventory")
    inv = inventory_service.create_inventory(db, p, data, user.id)
    db.refresh(inv)
    return inventory_out(inv, with_batches=True)


@router.get("/alerts")
def alerts(user: User = Pharmacist, db: Session = Depends(get_db), days: int = Query(60, ge=1, le=365)):
    p = get_staff_pharmacy(db, user)
    rows = db.scalars(select(PharmacyInventory).where(PharmacyInventory.pharmacy_id == p.id)).unique().all()
    low = [inventory_out(r) for r in rows if r.stock_status in ("low_stock", "out_of_stock")]
    today = date.today()
    exp = db.execute(select(MedicineBatch, PharmacyInventory).join(PharmacyInventory)
                     .where(PharmacyInventory.pharmacy_id == p.id, MedicineBatch.quantity > 0, MedicineBatch.expiry_date <= today + timedelta(days=days))
                     .order_by(MedicineBatch.expiry_date)).unique().all()
    expiring = [{"batch": BatchOut.model_validate(b).model_copy(update={"is_expired": b.expiry_date <= today, "days_to_expiry": (b.expiry_date - today).days}),
                 "inventory_id": inv.id, "medicine": f"{inv.medicine.brand_name} {inv.medicine.strength}"} for b, inv in exp]
    return {"low_stock": low, "expiring": expiring}


@router.get("/transactions", response_model=Page[StockTransactionOut])
def transactions(user: User = Pharmacist, db: Session = Depends(get_db), inventory_id: int | None = None, reason: str | None = None,
                 page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200)):
    p = get_staff_pharmacy(db, user)
    stmt = select(StockTransaction).where(StockTransaction.pharmacy_id == p.id)
    if inventory_id:
        stmt = stmt.where(StockTransaction.inventory_id == inventory_id)
    if reason:
        stmt = stmt.where(StockTransaction.reason == reason)
    items, total = paginate(db, stmt.order_by(StockTransaction.created_at.desc()), page, page_size)
    invs = {i.id: i for i in db.scalars(select(PharmacyInventory).where(PharmacyInventory.id.in_({t.inventory_id for t in items} or {-1}))).unique().all()}
    users = {u.id: u.full_name for u in db.scalars(select(User).where(User.id.in_({t.user_id for t in items if t.user_id} or {-1}))).unique().all()}
    out = []
    for t in items:
        o = StockTransactionOut.model_validate(t)
        inv = invs.get(t.inventory_id)
        o.medicine_name = f"{inv.medicine.brand_name} {inv.medicine.strength}" if inv else None
        o.user_name = users.get(t.user_id) if t.user_id else "System"
        out.append(o)
    return Page(items=out, total=total, page=page, page_size=page_size)


@router.get("/{inventory_id}", response_model=InventoryOut)
def get_item(inventory_id: int, user: User = Pharmacist, db: Session = Depends(get_db)):
    return inventory_out(_own(db, user, inventory_id), with_batches=True)


@router.patch("/{inventory_id}", response_model=InventoryOut)
def update_item(inventory_id: int, data: InventoryUpdate, user: User = Pharmacist, db: Session = Depends(get_db)):
    inv = _own(db, user, inventory_id, need="inventory")
    changes = data.model_dump(exclude_unset=True)
    old_price = float(inv.price)
    for k, v in changes.items():
        setattr(inv, k, v)
    audit(db, user.id, "inventory.update", "pharmacy_inventory", inv.id, {**changes, "old_price": old_price})
    db.commit()
    return inventory_out(inv, with_batches=True)


@router.post("/{inventory_id}/batches", response_model=InventoryOut, status_code=201)
def add_batch(inventory_id: int, data: BatchIn, user: User = Pharmacist, db: Session = Depends(get_db)):
    inv = _own(db, user, inventory_id, need="inventory")
    inventory_service.add_batch(db, inv, data, user.id)
    db.refresh(inv)
    return inventory_out(inv, with_batches=True)


@router.post("/{inventory_id}/adjust", response_model=InventoryOut)
def adjust(inventory_id: int, data: StockAdjustment, user: User = Pharmacist, db: Session = Depends(get_db)):
    _own(db, user, inventory_id, need="inventory")
    inv = inventory_service.adjust(db, inventory_id, data, user.id)
    db.refresh(inv)
    return inventory_out(inv, with_batches=True)

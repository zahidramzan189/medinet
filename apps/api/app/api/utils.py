import hashlib
import os
import uuid
from datetime import date

from fastapi import HTTPException, Request, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import PharmacyInventory, Reservation, User
from app.schemas.domain import (
    BatchOut,
    InventoryOut,
    MedicineOut,
    PharmacyOut,
    ReservationOut,
)

ALLOWED_SIGNATURES = {
    b"%PDF": ("application/pdf", ".pdf"),
    b"\x89PNG": ("image/png", ".png"),
    b"\xff\xd8\xff": ("image/jpeg", ".jpg"),
}


def client_ip(request: Request) -> str | None:
    return request.client.host if request.client else None


def paginate(db: Session, stmt, page: int, page_size: int):
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery())) or 0
    items = db.scalars(stmt.offset((page - 1) * page_size).limit(page_size)).unique().all()
    return items, total


def inventory_out(inv: PharmacyInventory, with_batches: bool = False) -> InventoryOut:
    today = date.today()
    live = [b for b in inv.batches if b.quantity > 0]
    nearest = min((b.expiry_date for b in live if b.expiry_date > today), default=None)
    batches = []
    if with_batches:
        for b in sorted(inv.batches, key=lambda b: b.expiry_date):
            bo = BatchOut.model_validate(b)
            bo.is_expired = b.expiry_date <= today
            bo.days_to_expiry = (b.expiry_date - today).days
            batches.append(bo)
    return InventoryOut(id=inv.id, pharmacy_id=inv.pharmacy_id, medicine=MedicineOut.model_validate(inv.medicine),
                        quantity_on_hand=inv.quantity_on_hand, reserved_quantity=inv.reserved_quantity,
                        available_quantity=inv.available_quantity, stock_status=inv.stock_status, price=float(inv.price),
                        low_stock_threshold=inv.low_stock_threshold, is_published=inv.is_published,
                        last_stock_update_at=inv.last_stock_update_at, nearest_expiry=nearest, batches=batches)


def reservation_out(db: Session, r: Reservation) -> ReservationOut:
    customer = db.get(User, r.customer_id)
    data = ReservationOut.model_validate(r)
    data.customer_name = customer.full_name if customer else None
    data.prescription_uploaded = bool(r.prescription_file)
    data.pharmacy = PharmacyOut.model_validate(r.pharmacy)
    return data


async def save_upload(file: UploadFile, subdir: str, allowed: tuple[str, ...] = ("application/pdf", "image/png", "image/jpeg")) -> dict:
    """Validates by magic bytes (not the client-supplied type), enforces size, stores under a random name."""
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    data = await file.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, f"File exceeds {settings.MAX_UPLOAD_MB} MB")
    mime = ext = None
    for sig, (m, e) in ALLOWED_SIGNATURES.items():
        if data.startswith(sig):
            mime, ext = m, e
            break
    if mime is None or mime not in allowed:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "Only PDF, PNG or JPEG files are accepted")
    folder = os.path.join(settings.UPLOAD_DIR, subdir)
    os.makedirs(folder, exist_ok=True)
    name = f"{uuid.uuid4().hex}{ext}"
    path = os.path.join(folder, name)
    with open(path, "wb") as fh:
        fh.write(data)
    return {"path": path, "mime": mime, "size": len(data), "sha256": hashlib.sha256(data).hexdigest(),
            "original": os.path.basename(file.filename or name)[:255]}

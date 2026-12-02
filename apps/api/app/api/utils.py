import hashlib
import os
import uuid
from datetime import date
from urllib.parse import quote

from fastapi import HTTPException, Request, UploadFile, status
from fastapi.responses import FileResponse, Response
from sqlalchemy import func, select, text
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

DB_PREFIX = "db://"

# Uploaded files are stored inside PostgreSQL (Neon), because Render's free disk is wiped on every restart/deploy.
_CREATE_STORED_FILES = text("""
    CREATE TABLE IF NOT EXISTS stored_files (
        id BIGSERIAL PRIMARY KEY,
        data BYTEA NOT NULL,
        mime_type VARCHAR(100) NOT NULL,
        size_bytes INTEGER NOT NULL,
        sha256 CHAR(64) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
""")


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


async def save_upload(file: UploadFile, subdir: str, allowed: tuple[str, ...] = ("application/pdf", "image/png", "image/jpeg"),
                      db: Session | None = None) -> dict:
    """Validates by magic bytes (not the client-supplied type), enforces size.
    With `db`, the file is stored permanently in PostgreSQL and the returned path is 'db://<id>'.
    Without `db`, it falls back to the old behaviour (disk under UPLOAD_DIR)."""
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    data = await file.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, f"File exceeds {settings.MAX_UPLOAD_MB} MB")
    if not data:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "The file is empty")
    mime = ext = None
    for sig, (m, e) in ALLOWED_SIGNATURES.items():
        if data.startswith(sig):
            mime, ext = m, e
            break
    if mime is None or mime not in allowed:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "Only PDF, PNG or JPEG files are accepted")

    sha = hashlib.sha256(data).hexdigest()
    name = f"{uuid.uuid4().hex}{ext}"
    original = os.path.basename(file.filename or name)[:255]

    if db is not None:
        db.execute(_CREATE_STORED_FILES)
        file_id = db.execute(
            text("INSERT INTO stored_files (data, mime_type, size_bytes, sha256) VALUES (:data, :mime, :size, :sha) RETURNING id"),
            {"data": data, "mime": mime, "size": len(data), "sha": sha},
        ).scalar_one()
        path = f"{DB_PREFIX}{file_id}"
    else:
        folder = os.path.join(settings.UPLOAD_DIR, subdir)
        os.makedirs(folder, exist_ok=True)
        path = os.path.join(folder, name)
        with open(path, "wb") as fh:
            fh.write(data)

    return {"path": path, "mime": mime, "size": len(data), "sha256": sha, "original": original}


def file_response(db: Session, path: str | None, mime: str | None = None, filename: str | None = None) -> Response:
    """Serves a stored upload, whether it lives in the database ('db://<id>') or on disk (older uploads)."""
    if not path:
        raise HTTPException(404, "File not found")
    if path.startswith(DB_PREFIX):
        try:
            file_id = int(path[len(DB_PREFIX):])
        except ValueError:
            raise HTTPException(404, "File not found")
        row = db.execute(text("SELECT data, mime_type FROM stored_files WHERE id = :id"), {"id": file_id}).first()
        if row is None:
            raise HTTPException(404, "File not found")
        safe_name = quote(filename or f"document-{file_id}")
        return Response(
            content=bytes(row.data),
            media_type=mime or row.mime_type,
            headers={
                "Content-Disposition": f"inline; filename*=UTF-8''{safe_name}",
                "Cache-Control": "private, no-store",
                "X-Content-Type-Options": "nosniff",
            },
        )
    if not os.path.exists(path):
        raise HTTPException(404, "This file is no longer available. Please upload it again.")
    return FileResponse(path, media_type=mime, filename=filename)
from datetime import date, timedelta

from sqlalchemy import select

from app.core.config import settings
from app.core.database import SessionLocal
from app.models import MedicineBatch, PharmacyInventory
from app.services import inventory_service, ml_service, reservation_service
from app.services.email import is_configured, send_email
from app.services.notifications import notify_pharmacy
from app.workers.celery_app import celery


@celery.task(autoretry_for=(Exception,), retry_backoff=True, max_retries=5)
def send_email_task(to: str, subject: str, body: str, action: list | None = None):
    res = send_email(to, subject, body, tuple(action) if action else None)
    if not res.sent and is_configured():
        raise RuntimeError(res.error or "email failed")  # let Celery retry real SMTP failures


@celery.task
def expire_reservations():
    with SessionLocal() as db:
        return reservation_service.expire_due(db)


@celery.task
def process_expired_batches():
    with SessionLocal() as db:
        return inventory_service.process_expired_batches(db)


@celery.task
def stock_alerts():
    with SessionLocal() as db:
        invs = db.scalars(select(PharmacyInventory)).unique().all()
        by_ph: dict[int, list[str]] = {}
        for i in invs:
            if i.stock_status in ("low_stock", "out_of_stock"):
                by_ph.setdefault(i.pharmacy_id, []).append(f"{i.medicine.brand_name} ({i.available_quantity} left)")
        for pid, items in by_ph.items():
            notify_pharmacy(db, pid, "stock", f"{len(items)} item(s) low on stock", ", ".join(items[:10]), "/pharmacy/inventory/low-stock")
        horizon = date.today() + timedelta(days=settings.EXPIRY_ALERT_DAYS)
        rows = db.execute(select(MedicineBatch, PharmacyInventory).join(PharmacyInventory)
                          .where(MedicineBatch.quantity > 0, MedicineBatch.expiry_date > date.today(), MedicineBatch.expiry_date <= horizon)).unique().all()
        exp: dict[int, int] = {}
        for _, inv in rows:
            exp[inv.pharmacy_id] = exp.get(inv.pharmacy_id, 0) + 1
        for pid, n in exp.items():
            notify_pharmacy(db, pid, "expiry", f"{n} batch(es) expiring soon", f"Batches expiring within {settings.EXPIRY_ALERT_DAYS} days.", "/pharmacy/inventory/expiry")
        db.commit()
        return {"low": len(by_ph), "expiring": len(exp)}


@celery.task
def anomaly_scan():
    with SessionLocal() as db:
        return ml_service.scan_anomalies(db)


@celery.task
def train_demand():
    with SessionLocal() as db:
        return ml_service.train_demand(db).status

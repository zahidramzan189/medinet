"""Background jobs that run inside the API process (no Celery worker or Redis needed).

On Render's free plan there is no worker service, so without this:
  * reservations never expire, and the stock they hold stays locked forever;
  * expired medicine batches keep counting as stock until someone edits that item.

A daemon thread wakes up every minute and runs:
  * every 5 minutes - expire overdue reservations and release their stock
  * once a day      - remove expired batches from stock (after 00:15 Pakistan time)
  * once a day      - low-stock and expiry-soon alerts to pharmacies (after 08:00 Pakistan time)

A Postgres advisory lock makes sure only one process runs a job even if the API is scaled to several instances.
Turn it off with INLINE_JOBS=false (for example when a real Celery worker + beat is running).
"""
import logging
import threading
import time
from datetime import datetime, timedelta, timezone

from sqlalchemy import text

from app.core.database import SessionLocal, engine

log = logging.getLogger("medinet.jobs")
PKT = timezone(timedelta(hours=5))  # Pakistan time, no daylight saving
_started = False


def _run(name: str, lock_id: int, fn) -> None:
    """Run one job while holding a Postgres advisory lock on its own connection (so two API instances never
    run the same job at once). An error is logged and never kills the scheduler thread."""
    try:
        with engine.connect() as lock_conn:
            if not lock_conn.scalar(text("SELECT pg_try_advisory_lock(:k)"), {"k": lock_id}):
                return
            try:
                with SessionLocal() as db:
                    result = fn(db)
                if result:
                    log.info("job %s: %s", name, result)
            finally:
                lock_conn.execute(text("SELECT pg_advisory_unlock(:k)"), {"k": lock_id})
                lock_conn.commit()
    except Exception:
        log.exception("job %s failed", name)


def _expire_reservations(db):
    from app.services import reservation_service
    return reservation_service.expire_due(db)


def _expired_batches(db):
    from app.services import inventory_service
    return inventory_service.process_expired_batches(db)


def _stock_alerts(db):
    from app.workers.tasks import stock_alerts
    return stock_alerts()  # Celery tasks can be called directly; it opens its own session


def _daily(name: str, lock_id: int, fn, today: str) -> None:
    """Run a daily job once per day. The last run date is kept in system_settings, so Render restarting or
    waking the free instance several times a day does not send the same alerts again."""
    key = f"job:{name}"

    def once(db):
        from app.models import SystemSetting
        row = db.get(SystemSetting, key)
        if row is not None and (row.value or {}).get("date") == today:
            return None
        result = fn(db)
        row = db.get(SystemSetting, key)
        if row is None:
            db.add(SystemSetting(key=key, value={"date": today}))
        else:
            row.value = {"date": today}
        db.commit()
        return result

    _run(name, lock_id, once)


def _loop() -> None:
    last_expiry = 0.0
    time.sleep(20)  # let the app finish starting
    while True:
        now = time.time()
        if now - last_expiry >= 300:
            _run("expire-reservations", 7301, _expire_reservations)
            last_expiry = now
        local = datetime.now(PKT)
        today = local.date().isoformat()
        if (local.hour, local.minute) >= (0, 15):
            _daily("process-expired-batches", 7302, _expired_batches, today)
        if local.hour >= 8:
            _daily("stock-alerts", 7303, _stock_alerts, today)
        time.sleep(60)


def start() -> None:
    global _started
    if _started:
        return
    _started = True
    threading.Thread(target=_loop, name="medinet-jobs", daemon=True).start()
    log.info("inline background jobs started")
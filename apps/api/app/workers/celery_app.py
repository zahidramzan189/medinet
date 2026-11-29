from celery import Celery
from celery.schedules import crontab

from app.core.config import settings

celery = Celery("medinet", broker=settings.REDIS_URL, backend=settings.REDIS_URL, include=["app.workers.tasks"])
celery.conf.update(
    timezone="Asia/Karachi", task_acks_late=True, worker_prefetch_multiplier=1,
    beat_schedule={
        "expire-reservations": {"task": "app.workers.tasks.expire_reservations", "schedule": 300.0},
        "process-expired-batches": {"task": "app.workers.tasks.process_expired_batches", "schedule": crontab(hour=0, minute=15)},
        "stock-and-expiry-alerts": {"task": "app.workers.tasks.stock_alerts", "schedule": crontab(hour=8, minute=0)},
        "anomaly-scan": {"task": "app.workers.tasks.anomaly_scan", "schedule": crontab(hour=2, minute=0)},
        "train-demand": {"task": "app.workers.tasks.train_demand", "schedule": crontab(hour=3, minute=0, day_of_week=1)},
    },
)

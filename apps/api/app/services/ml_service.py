"""Bridges the database and the ML modules: data extraction, training, persistence."""
import os
from datetime import UTC, date, datetime, timedelta

import joblib
import pandas as pd
from sqlalchemy import Date, cast, func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.ml import anomaly, demand
from app.models import (
    AnomalyFlag,
    DemandPrediction,
    MedicineBatch,
    MLModelMetadata,
    Pharmacy,
    PharmacyInventory,
    Reservation,
    ReservationItem,
    SearchHistory,
    StockTransaction,
)
from app.models.base import ReservationStatus as RS
from app.models.base import StockReason


def demand_frame(db: Session, days: int = 365) -> pd.DataFrame:
    since = datetime.now(UTC) - timedelta(days=days)
    s = db.execute(select(cast(SearchHistory.created_at, Date).label("date"), SearchHistory.matched_medicine_id.label("medicine_id"),
                          SearchHistory.city, func.count().label("searches"))
                   .where(SearchHistory.created_at >= since, SearchHistory.matched_medicine_id.is_not(None))
                   .group_by("date", "medicine_id", SearchHistory.city)).all()
    r = db.execute(select(cast(Reservation.created_at, Date).label("date"), ReservationItem.medicine_id, Pharmacy.city,
                          func.sum(ReservationItem.quantity).label("reserved_units"))
                   .join(Reservation, ReservationItem.reservation_id == Reservation.id).join(Pharmacy, Reservation.pharmacy_id == Pharmacy.id)
                   .where(Reservation.created_at >= since, Reservation.status.notin_([RS.REJECTED]))
                   .group_by("date", ReservationItem.medicine_id, Pharmacy.city)).all()
    t = db.execute(select(cast(StockTransaction.created_at, Date).label("date"), StockTransaction.medicine_id, Pharmacy.city,
                          (-func.sum(StockTransaction.change)).label("dispensed_units"))
                   .join(Pharmacy, StockTransaction.pharmacy_id == Pharmacy.id)
                   .where(StockTransaction.created_at >= since, StockTransaction.reason == StockReason.SALE)
                   .group_by("date", StockTransaction.medicine_id, Pharmacy.city)).all()
    frames = [pd.DataFrame(x, columns=cols) for x, cols in (
        (s, ["date", "medicine_id", "city", "searches"]), (r, ["date", "medicine_id", "city", "reserved_units"]),
        (t, ["date", "medicine_id", "city", "dispensed_units"]))]
    df = pd.concat(frames, ignore_index=True)
    if df.empty:
        return pd.DataFrame(columns=["date", "medicine_id", "city", "searches", "reserved_units", "dispensed_units"])
    for c in ("searches", "reserved_units", "dispensed_units"):
        df[c] = pd.to_numeric(df.get(c), errors="coerce").fillna(0)
    return df


def train_demand(db: Session, horizon: int = 14, top_n: int = 50) -> MLModelMetadata:
    df = demand_frame(db)
    res = demand.train(df, min_days=settings.ML_MIN_TRAINING_DAYS)
    version = datetime.now(UTC).strftime("%Y%m%d%H%M%S")
    meta = MLModelMetadata(model_name="demand_forecast", version=version, algorithm="HistGradientBoostingRegressor (lag/rolling/calendar features)",
                           training_rows=res.training_rows, metrics=res.metrics, status=res.status, notes=res.message)
    if res.status == "trained":
        os.makedirs(settings.ML_MODEL_DIR, exist_ok=True)
        path = os.path.join(settings.ML_MODEL_DIR, f"demand_{version}.joblib")
        joblib.dump(res, path)
        meta.artifact_path = path
        db.query(MLModelMetadata).filter(MLModelMetadata.model_name == "demand_forecast").update({"is_active": False})
        meta.is_active = True
        top = df.assign(d=df["reserved_units"] + df["dispensed_units"]).groupby(["medicine_id", "city"])["d"].sum().nlargest(top_n).index
        for mid, city in top:
            for row in demand.forecast(res, df, int(mid), city, horizon):
                db.add(DemandPrediction(medicine_id=int(mid), city=city, target_date=date.fromisoformat(row["date"]), predicted_demand=row["predicted"],
                                        lower_bound=row["lower"], upper_bound=row["upper"], model_version=version))
    db.add(meta)
    db.commit()
    return meta


def scan_anomalies(db: Session, days: int = 90) -> int:
    since = datetime.now(UTC) - timedelta(days=days)
    tx = pd.DataFrame(db.execute(select(StockTransaction.id, StockTransaction.pharmacy_id, StockTransaction.medicine_id, StockTransaction.change,
                                        StockTransaction.previous_quantity, StockTransaction.reason, StockTransaction.created_at)
                                 .where(StockTransaction.created_at >= since)).all(),
                      columns=["id", "pharmacy_id", "medicine_id", "change", "previous_quantity", "reason", "created_at"])
    b = pd.DataFrame(db.execute(select(MedicineBatch.id, PharmacyInventory.pharmacy_id, PharmacyInventory.medicine_id, MedicineBatch.batch_number,
                                       MedicineBatch.manufacture_date, MedicineBatch.expiry_date).join(PharmacyInventory)).all(),
                     columns=["id", "pharmacy_id", "medicine_id", "batch_number", "manufacture_date", "expiry_date"])
    flags = anomaly.detect(tx, b)
    existing = {(a.rule, a.stock_transaction_id, a.pharmacy_id, a.medicine_id) for a in db.scalars(select(AnomalyFlag)).all()}
    n = 0
    for f in flags:
        key = (f.rule, f.stock_transaction_id, f.pharmacy_id, f.medicine_id)
        if key in existing:
            continue
        db.add(AnomalyFlag(pharmacy_id=f.pharmacy_id, medicine_id=f.medicine_id, stock_transaction_id=f.stock_transaction_id,
                           rule=f.rule, score=f.score, explanation=f.explanation))
        n += 1
    db.commit()
    return n

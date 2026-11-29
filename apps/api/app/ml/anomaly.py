"""Inventory anomaly detection.

Two layers:
  1. Transparent rules (always on) — unexplained large increases, bursts of manual
     adjustments, inconsistent batch data.
  2. IsolationForest over per-transaction features (when >= MIN_ROWS_FOR_MODEL rows exist).

Output is a list of *flags for human review* with a plain-language explanation. Nothing
here accuses a user of wrongdoing or changes any data.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest

MIN_ROWS_FOR_MODEL = 60
REASON_CODES = {
    "initial_stock": 0, "purchase_received": 1, "sale": 2, "reservation_collected": 3,
    "manual_adjustment": 4, "damaged": 5, "expired_removal": 6, "customer_return": 7,
}


@dataclass
class Flag:
    pharmacy_id: int
    medicine_id: int | None
    stock_transaction_id: int | None
    rule: str
    score: float
    explanation: str


def transaction_features(tx: pd.DataFrame) -> pd.DataFrame:
    """tx columns: id, pharmacy_id, medicine_id, change, previous_quantity, reason, created_at"""
    df = tx.copy()
    df["created_at"] = pd.to_datetime(df["created_at"], utc=True)
    df = df.sort_values("created_at")
    grp = df.groupby(["pharmacy_id", "medicine_id"])
    df["abs_change"] = df["change"].abs()
    med = grp["abs_change"].transform("median").replace(0, 1)
    df["rel_change"] = df["abs_change"] / med
    df["pct_of_stock"] = df["abs_change"] / df["previous_quantity"].clip(lower=1)
    df["hour"] = df["created_at"].dt.hour
    df["reason_code"] = df["reason"].map(REASON_CODES).fillna(-1)
    df["secs_since_prev"] = grp["created_at"].diff().dt.total_seconds().fillna(86400 * 7).clip(upper=86400 * 30)
    df["is_manual"] = (df["reason"] == "manual_adjustment").astype(int)
    df["manual_24h"] = (
        df.set_index("created_at").groupby(["pharmacy_id", "medicine_id"])["is_manual"]
        .transform(lambda s: s.rolling("24h").sum()).to_numpy()
    )
    return df


def rule_flags(df: pd.DataFrame) -> list[Flag]:
    flags: list[Flag] = []
    for r in df.itertuples():
        if r.change > 0 and r.reason in ("manual_adjustment",) and r.rel_change >= 8 and r.abs_change >= 50:
            flags.append(Flag(r.pharmacy_id, r.medicine_id, r.id, "unexplained_large_increase", min(1.0, r.rel_change / 20),
                              f"Stock increased by {r.change} units via manual adjustment, about {r.rel_change:.0f}× the usual movement, without a purchase record."))
        if r.change < 0 and r.reason in ("manual_adjustment", "damaged") and r.pct_of_stock >= 0.6 and r.abs_change >= 30:
            flags.append(Flag(r.pharmacy_id, r.medicine_id, r.id, "unusual_large_decrease", min(1.0, r.pct_of_stock),
                              f"{abs(r.change)} units ({r.pct_of_stock:.0%} of stock) removed as '{r.reason}'."))
        if r.manual_24h >= 4:
            flags.append(Flag(r.pharmacy_id, r.medicine_id, r.id, "repeated_manual_adjustments", min(1.0, r.manual_24h / 8),
                              f"{int(r.manual_24h)} manual adjustments for the same medicine within 24 hours."))
    # De-duplicate repeated-adjustment flags to one per pharmacy/medicine/day
    seen, unique = set(), []
    for f in flags:
        key = (f.rule, f.pharmacy_id, f.medicine_id) if f.rule == "repeated_manual_adjustments" else (f.rule, f.stock_transaction_id)
        if key not in seen:
            seen.add(key)
            unique.append(f)
    return unique


def batch_flags(batches: pd.DataFrame) -> list[Flag]:
    """batches columns: id, pharmacy_id, medicine_id, batch_number, manufacture_date, expiry_date"""
    flags: list[Flag] = []
    if batches.empty:
        return flags
    b = batches.copy()
    b["expiry_date"] = pd.to_datetime(b["expiry_date"])
    b["manufacture_date"] = pd.to_datetime(b["manufacture_date"])
    shelf = (b["expiry_date"] - b["manufacture_date"]).dt.days
    for r, days in zip(b.itertuples(), shelf, strict=False):
        if pd.notna(days) and days > 365 * 6:
            flags.append(Flag(r.pharmacy_id, r.medicine_id, None, "implausible_shelf_life", 0.6,
                              f"Batch {r.batch_number} has a shelf life of {days / 365:.1f} years, which is unusually long."))
    dup = b.groupby(["pharmacy_id", "batch_number"])["medicine_id"].nunique()
    for (pid, bn), n in dup[dup > 1].items():
        flags.append(Flag(int(pid), None, None, "batch_number_reused", 0.7,
                          f"Batch number {bn} is recorded for {n} different medicines at the same pharmacy."))
    return flags


def model_flags(df: pd.DataFrame, contamination: float = 0.02) -> list[Flag]:
    if len(df) < MIN_ROWS_FOR_MODEL:
        return []
    cols = ["change", "rel_change", "pct_of_stock", "hour", "reason_code", "secs_since_prev", "manual_24h"]
    X = df[cols].to_numpy(dtype=float)
    X = np.log1p(np.abs(X)) * np.sign(X)
    iso = IsolationForest(n_estimators=200, contamination=contamination, random_state=7)
    iso.fit(X)
    raw = -iso.score_samples(X)
    pred = iso.predict(X)
    lo, hi = raw.min(), raw.max()
    norm = (raw - lo) / (hi - lo + 1e-9)
    flags = []
    for r, p, s in zip(df.itertuples(), pred, norm, strict=False):
        if p == -1:
            flags.append(Flag(r.pharmacy_id, r.medicine_id, r.id, "statistical_outlier", round(float(s), 3),
                              f"Transaction pattern (change {r.change:+d}, reason '{r.reason}', {r.hour:02d}:00) is unusual compared with this network's history."))
    return flags


def detect(transactions: pd.DataFrame, batches: pd.DataFrame | None = None) -> list[Flag]:
    flags: list[Flag] = []
    if transactions is not None and not transactions.empty:
        feats = transaction_features(transactions)
        flags += rule_flags(feats)
        ruled = {f.stock_transaction_id for f in flags}
        flags += [f for f in model_flags(feats) if f.stock_transaction_id not in ruled]
    if batches is not None:
        flags += batch_flags(batches)
    return flags

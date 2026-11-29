"""Medicine demand forecasting.

Input: a daily panel with columns
    date, medicine_id, city, searches, reserved_units, dispensed_units
Target ("demand") = reserved_units + dispensed_units (units customers actually wanted).

Model: HistGradientBoostingRegressor over lag / rolling / calendar / search-signal features,
validated on a chronological hold-out against a seasonal-naive baseline. Forecasts are made
recursively; intervals come from empirical hold-out residual quantiles.

If there is not enough history the trainer returns status="insufficient_data" and no forecast —
the UI shows that explicitly instead of fabricated numbers.
"""
from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error

LAGS = (1, 7, 14)
FEATURES = ["lag_1", "lag_7", "lag_14", "roll_7", "roll_28", "search_lag_1", "search_roll_7", "dow", "month", "dom", "series_mean"]


@dataclass
class DemandModelResult:
    status: str  # trained | insufficient_data
    message: str
    training_rows: int = 0
    metrics: dict = field(default_factory=dict)
    model: HistGradientBoostingRegressor | None = None
    residual_q: tuple[float, float] = (0.0, 0.0)
    series_means: dict = field(default_factory=dict)


def _complete_panel(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df["date"] = pd.to_datetime(df["date"]).dt.normalize()
    df["city"] = df["city"].fillna("ALL")
    df["demand"] = df["reserved_units"].fillna(0) + df["dispensed_units"].fillna(0)
    df = df.groupby(["medicine_id", "city", "date"], as_index=False)[["demand", "searches"]].sum()
    out = []
    for (mid, city), g in df.groupby(["medicine_id", "city"]):
        idx = pd.date_range(g["date"].min(), g["date"].max(), freq="D")
        g = g.set_index("date").reindex(idx).rename_axis("date").reset_index()
        g["medicine_id"], g["city"] = mid, city
        g[["demand", "searches"]] = g[["demand", "searches"]].fillna(0)
        out.append(g)
    return pd.concat(out, ignore_index=True) if out else df


def build_features(panel: pd.DataFrame) -> pd.DataFrame:
    panel = panel.sort_values(["medicine_id", "city", "date"]).copy()
    g = panel.groupby(["medicine_id", "city"], group_keys=False)
    for lag in LAGS:
        panel[f"lag_{lag}"] = g["demand"].shift(lag)
    panel["roll_7"] = g["demand"].transform(lambda s: s.shift(1).rolling(7, min_periods=3).mean())
    panel["roll_28"] = g["demand"].transform(lambda s: s.shift(1).rolling(28, min_periods=7).mean())
    panel["search_lag_1"] = g["searches"].shift(1)
    panel["search_roll_7"] = g["searches"].transform(lambda s: s.shift(1).rolling(7, min_periods=3).mean())
    panel["series_mean"] = g["demand"].transform(lambda s: s.shift(1).expanding(min_periods=7).mean())
    panel["dow"] = panel["date"].dt.dayofweek
    panel["month"] = panel["date"].dt.month
    panel["dom"] = panel["date"].dt.day
    return panel


def train(df: pd.DataFrame, min_days: int = 28, holdout_days: int = 14) -> DemandModelResult:
    if df is None or df.empty:
        return DemandModelResult("insufficient_data", "No historical search, reservation or stock-movement data yet.")
    panel = _complete_panel(df)
    span_days = (panel["date"].max() - panel["date"].min()).days + 1
    if span_days < min_days + holdout_days:
        return DemandModelResult(
            "insufficient_data",
            f"Only {span_days} days of history; at least {min_days + holdout_days} are needed for a validated forecast.",
        )
    if panel["demand"].sum() < 30:
        return DemandModelResult("insufficient_data", "Too few demand events to learn a reliable pattern.")

    feats = build_features(panel).dropna(subset=FEATURES)
    cutoff = feats["date"].max() - pd.Timedelta(days=holdout_days)
    tr, te = feats[feats["date"] <= cutoff], feats[feats["date"] > cutoff]
    if len(tr) < 50 or te.empty:
        return DemandModelResult("insufficient_data", "Not enough rows after feature construction.")

    model = HistGradientBoostingRegressor(max_iter=300, learning_rate=0.05, max_leaf_nodes=31, l2_regularization=1.0, random_state=42)
    model.fit(tr[FEATURES], tr["demand"])
    pred = np.clip(model.predict(te[FEATURES]), 0, None)
    baseline = te["lag_7"].to_numpy()

    mae = mean_absolute_error(te["demand"], pred)
    rmse = float(np.sqrt(mean_squared_error(te["demand"], pred)))
    base_mae = mean_absolute_error(te["demand"], baseline)
    denom = np.maximum(te["demand"].to_numpy(), 1)
    wape = float(np.abs(te["demand"].to_numpy() - pred).sum() / denom.sum())
    resid = te["demand"].to_numpy() - pred

    # Refit on everything for forecasting
    model.fit(feats[FEATURES], feats["demand"])
    means = feats.groupby(["medicine_id", "city"])["demand"].mean().to_dict()
    metrics = {
        "mae": round(float(mae), 3),
        "rmse": round(rmse, 3),
        "wape": round(wape, 3),
        "baseline_mae_seasonal_naive": round(float(base_mae), 3),
        "skill_vs_baseline": round(float(1 - mae / base_mae), 3) if base_mae > 0 else None,
        "holdout_days": holdout_days,
        "history_days": int(span_days),
        "series": int(feats.groupby(["medicine_id", "city"]).ngroups),
    }
    return DemandModelResult(
        "trained", "Model trained and validated on a chronological hold-out.", training_rows=int(len(feats)),
        metrics=metrics, model=model, residual_q=(float(np.quantile(resid, 0.1)), float(np.quantile(resid, 0.9))),
        series_means=means,
    )


def forecast(result: DemandModelResult, df: pd.DataFrame, medicine_id: int, city: str | None, horizon: int = 14) -> list[dict]:
    if result.status != "trained" or result.model is None:
        return []
    panel = _complete_panel(df)
    city = city or "ALL"
    hist = panel[(panel["medicine_id"] == medicine_id) & (panel["city"] == city)].sort_values("date")
    if len(hist) < 28:
        return []
    hist = hist[["date", "medicine_id", "city", "demand", "searches"]].copy()
    lo, hi = result.residual_q
    out = []
    recent_search = hist["searches"].tail(7).mean()
    for _ in range(horizon):
        nxt = hist["date"].max() + pd.Timedelta(days=1)
        row = pd.DataFrame([{"date": nxt, "medicine_id": medicine_id, "city": city, "demand": np.nan, "searches": recent_search}])
        feats = build_features(pd.concat([hist, row], ignore_index=True)).iloc[[-1]]
        feats[FEATURES] = feats[FEATURES].fillna(0)
        yhat = float(max(0.0, result.model.predict(feats[FEATURES])[0]))
        out.append({"date": nxt.date().isoformat(), "predicted": round(yhat, 2), "lower": round(max(0.0, yhat + lo), 2), "upper": round(yhat + hi, 2)})
        row["demand"] = yhat
        hist = pd.concat([hist, row], ignore_index=True)
    return out

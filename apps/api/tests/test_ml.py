"""AI/ML unit tests — pure Python, no database required."""
import numpy as np
import pandas as pd
import pytest

from app.ml import anomaly
from app.ml.alternatives import find_alternatives
from app.ml.chatbot import MediNetAssistant
from app.ml.demand import forecast, train
from app.ml.search_matcher import CatalogRecord, MedicineSearchIndex
from app.ml.text import apply_synonyms, extract_strength, normalize, normalize_strength

CATALOG = [
    CatalogRecord(1, "Panadol", "Paracetamol", "500mg", "tablet", "GSK", "Analgesics", ["Paracetamol"]),
    CatalogRecord(2, "Panadol Extra", "Paracetamol + Caffeine", "500mg/65mg", "tablet", "GSK", "Analgesics", ["Paracetamol", "Caffeine"]),
    CatalogRecord(3, "Calpol", "Paracetamol", "120mg/5ml", "syrup", "GSK", "Analgesics", ["Paracetamol"]),
    CatalogRecord(4, "Augmentin", "Amoxicillin + Clavulanic acid", "625mg", "tablet", "GSK", "Antibiotics", ["Amoxicillin", "Clavulanic acid"]),
    CatalogRecord(5, "Amoxil", "Amoxicillin", "500mg", "capsule", "GSK", "Antibiotics", ["Amoxicillin"]),
    CatalogRecord(6, "Brufen", "Ibuprofen", "400mg", "tablet", "Abbott", "Analgesics", ["Ibuprofen"]),
    CatalogRecord(7, "Risek", "Omeprazole", "20mg", "capsule", "Getz Pharma", "Gastro", ["Omeprazole"]),
    CatalogRecord(8, "Febrol", "Paracetamol", "500mg", "tablet", "Highnoon", "Analgesics", ["Paracetamol"]),
    CatalogRecord(9, "Ventolin", "Salbutamol", "100mcg", "inhaler", "GSK", "Respiratory", ["Salbutamol"]),
    CatalogRecord(10, "Unverified Pill", "Paracetamol", "500mg", "tablet", "Unknown", None, ["Paracetamol"], is_verified=False),
]


@pytest.fixture(scope="module")
def index():
    return MedicineSearchIndex(CATALOG)


# ---------- text ----------
def test_normalize_and_strength():
    assert normalize("Panadol500MG") == "panadol 500 mg"
    assert normalize_strength("0.5 g") == "500 mg"
    assert normalize_strength("250mg/5ml") == "250 mg/5 ml"
    assert extract_strength("panadol 500 mg tabs") == "500 mg"
    assert "paracetamol" in apply_synonyms("Acetaminophen 500")


# ---------- search ----------
def test_brand_exact_with_strength_ranks_first(index):
    res = index.search("Panadol 500mg")
    assert res[0].id == 1
    assert res[0].strength_match is True


@pytest.mark.parametrize("q,expected", [("panadool", 1), ("augmentn", 4), ("amoxcilin", 5), ("brufin", 6), ("rysek", 7)])
def test_typo_tolerance(index, q, expected):
    ids = [m.id for m in index.search(q, limit=5)]
    assert expected in ids, (q, ids)


def test_generic_and_synonym_search(index):
    ids = {m.id for m in index.search("acetaminophen")}
    assert {1, 3, 8} <= ids


def test_ingredient_search_finds_combination(index):
    ids = [m.id for m in index.search("clavulanic acid")]
    assert 4 in ids


def test_manufacturer_search(index):
    ids = {m.id for m in index.search("Getz Pharma")}
    assert 7 in ids


def test_unverified_records_never_returned(index):
    ids = {m.id for nq in ("paracetamol", "unverified pill", "unknown") for m in index.search(nq)}
    assert 10 not in ids


def test_gibberish_returns_nothing(index):
    assert index.search("xqzzvbnm") == []


def test_did_you_mean(index):
    assert index.did_you_mean("panadool") == "panadol"
    assert index.did_you_mean("panadol") is None


# ---------- alternatives ----------
def test_alternatives_same_formulation_only_same_ingredient():
    target = CATALOG[0]
    out = find_alternatives(target, CATALOG)
    same = {a["id"] for a in out["same_formulation"]}
    related = {a["id"] for a in out["related"]}
    assert same == {8}           # Febrol 500mg tablet
    assert 3 in related          # Calpol syrup: same ingredient, different form
    assert 2 not in same | related  # combination product is a different ingredient set
    assert 10 not in same | related  # unverified
    assert all(a["requires_pharmacist_verification"] for a in out["same_formulation"])
    assert "pharmacist" in out["disclaimer"].lower()


# ---------- demand ----------
def _synthetic(days=120, seed=0):
    rng = np.random.default_rng(seed)
    dates = pd.date_range("2026-01-01", periods=days, freq="D")
    rows = []
    for mid, base in ((1, 20), (4, 8)):
        for d in dates:
            weekly = 1.4 if d.dayofweek in (0, 1) else 1.0
            lam = base * weekly * (1 + 0.003 * (d - dates[0]).days)
            rows.append({"date": d, "medicine_id": mid, "city": "Lahore", "searches": rng.poisson(lam * 3),
                         "reserved_units": rng.poisson(lam * 0.6), "dispensed_units": rng.poisson(lam * 0.4)})
    return pd.DataFrame(rows)


def test_demand_insufficient_data_is_honest():
    res = train(_synthetic(days=20))
    assert res.status == "insufficient_data"
    assert res.model is None
    assert forecast(res, _synthetic(days=20), 1, "Lahore") == []


def test_demand_trains_and_beats_baseline():
    df = _synthetic()
    res = train(df)
    assert res.status == "trained"
    m = res.metrics
    assert m["mae"] > 0 and m["rmse"] >= m["mae"]
    assert m["mae"] < m["baseline_mae_seasonal_naive"] * 1.1  # at least competitive with seasonal naive
    fc = forecast(res, df, 1, "Lahore", horizon=7)
    assert len(fc) == 7
    assert all(f["lower"] <= f["predicted"] <= f["upper"] for f in fc)
    assert 5 < np.mean([f["predicted"] for f in fc]) < 60


# ---------- anomaly ----------
def _tx(n=150, seed=1):
    rng = np.random.default_rng(seed)
    t0 = pd.Timestamp("2026-06-01", tz="UTC")
    rows, qty = [], 200
    for i in range(n):
        ch = int(-rng.integers(1, 6)) if i % 5 else int(rng.integers(20, 40))
        reason = "sale" if ch < 0 else "purchase_received"
        rows.append({"id": i + 1, "pharmacy_id": 1, "medicine_id": 1, "change": ch, "previous_quantity": qty,
                     "reason": reason, "created_at": t0 + pd.Timedelta(hours=6 * i + 10)})
        qty = max(0, qty + ch)
    return rows


def test_anomaly_flags_suspicious_increase_and_bursts():
    rows = _tx()
    t = rows[-1]["created_at"]
    rows.append({"id": 9001, "pharmacy_id": 1, "medicine_id": 1, "change": 900, "previous_quantity": 150,
                 "reason": "manual_adjustment", "created_at": t + pd.Timedelta(hours=1)})
    for k in range(5):
        rows.append({"id": 9100 + k, "pharmacy_id": 1, "medicine_id": 1, "change": -3, "previous_quantity": 1000,
                     "reason": "manual_adjustment", "created_at": t + pd.Timedelta(hours=2 + k)})
    flags = anomaly.detect(pd.DataFrame(rows))
    rules = {f.rule for f in flags}
    assert "unexplained_large_increase" in rules
    assert "repeated_manual_adjustments" in rules
    assert any(f.stock_transaction_id == 9001 for f in flags)
    # Normal traffic should be mostly unflagged
    assert sum(1 for f in flags if f.stock_transaction_id and f.stock_transaction_id < 9000) <= 6
    assert all("fraud" not in f.explanation.lower() for f in flags)


def test_batch_inconsistency_flags():
    b = pd.DataFrame([
        {"id": 1, "pharmacy_id": 1, "medicine_id": 1, "batch_number": "B1", "manufacture_date": "2025-01-01", "expiry_date": "2027-01-01"},
        {"id": 2, "pharmacy_id": 1, "medicine_id": 2, "batch_number": "B1", "manufacture_date": "2025-01-01", "expiry_date": "2027-01-01"},
        {"id": 3, "pharmacy_id": 1, "medicine_id": 3, "batch_number": "B9", "manufacture_date": "2020-01-01", "expiry_date": "2034-01-01"},
    ])
    rules = {f.rule for f in anomaly.batch_flags(b)}
    assert rules == {"batch_number_reused", "implausible_shelf_life"}


def test_anomaly_small_data_uses_rules_only():
    assert anomaly.model_flags(anomaly.transaction_features(pd.DataFrame(_tx(10)))) == []


# ---------- chatbot ----------
@pytest.fixture(scope="module")
def bot():
    return MediNetAssistant()


@pytest.mark.parametrize("msg,intent", [
    ("where can I get augmentin", "search_medicine"),
    ("nearest pharmacy", "find_pharmacy"),
    ("how do I cancel my reservation", "cancel_reservation"),
    ("forgot my password", "account_help"),
    ("register my pharmacy", "pharmacy_registration"),
])
def test_chatbot_intents(bot, msg, intent):
    assert bot.respond(msg).intent == intent


@pytest.mark.parametrize("msg", ["what should I take for fever", "what dose of panadol for my child", "prescribe me antibiotics"])
def test_chatbot_refuses_medical_advice(bot, msg):
    r = bot.respond(msg)
    assert r.intent == "medical_advice"
    assert "can't give medical advice" in r.reply


def test_chatbot_emergency(bot):
    r = bot.respond("my father has chest pain")
    assert r.intent == "emergency" and "1122" in r.reply


def test_chatbot_extracts_medicine(bot):
    r = bot.respond("find Panadol 500mg")
    assert r.links and "Panadol 500mg" in r.links[0]["href"]

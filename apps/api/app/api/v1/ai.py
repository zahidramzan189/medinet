import logging

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import rate_limit
from app.core.config import settings
from app.core.database import get_db
from app.core.deps import get_optional_user, require_roles
from app.ml.chatbot import get_assistant
from app.models import (
    AnomalyFlag,
    DemandPrediction,
    Medicine,
    MLModelMetadata,
    Pharmacy,
    Reservation,
    User,
)
from app.models.base import RoleName
from app.schemas.domain import AnomalyOut, AnomalyReview, ChatIn, ChatOut
from app.services import ml_service
from app.services.audit import audit
from app.services.visibility import live_pharmacy

router = APIRouter(prefix="/ai", tags=["ai"])
log = logging.getLogger("medinet.ai")
Network = Depends(require_roles(RoleName.ADMIN, RoleName.ANALYST))
Admin = Depends(require_roles(RoleName.ADMIN))

LLM_SYSTEM = (
    "You are the MediNet assistant for a Pakistani medicine-availability platform. You ONLY help with: using the platform, "
    "searching for medicines by name, finding pharmacies, and reservations. Never diagnose, never recommend which medicine "
    "to take, never give doses, never suggest substitutions. If asked, tell the user to consult a doctor or pharmacist. "
    "For emergencies tell them to call 1122. Reply in at most 3 short sentences."
)


def _llm_rephrase(user_text: str, draft: str) -> str | None:
    if not (settings.LLM_API_KEY and settings.LLM_API_URL and settings.LLM_MODEL):
        return None
    try:
        r = httpx.post(settings.LLM_API_URL, timeout=8, headers={"Authorization": f"Bearer {settings.LLM_API_KEY}"}, json={
            "model": settings.LLM_MODEL, "temperature": 0.2, "max_tokens": 160,
            "messages": [{"role": "system", "content": LLM_SYSTEM},
                         {"role": "user", "content": f"User said: {user_text}\nApproved answer to convey: {draft}"}]})
        r.raise_for_status()
        return r.json()["choices"][0]["message"]["content"].strip()
    except Exception:
        log.warning("LLM call failed; using rule-based reply", exc_info=True)
        return None


def _enrich(db: Session, r, text: str, user: User | None, lat: float | None, lng: float | None) -> None:
    """Attach live MediNet data to the reply. Any failure here leaves the plain rule-based reply intact."""
    from app.schemas.domain import PharmacyOut
    from app.services import search_service

    if lat is None and user is not None and user.profile is not None and user.profile.latitude is not None:
        lat, lng = user.profile.latitude, user.profile.longitude
    city = user.profile.city if (user is not None and user.profile is not None and lat is None) else None

    if r.intent in ("search_medicine", "price_compare"):
        med = get_assistant().extract_medicine(text)
        if not med:
            return
        res = search_service.search(db, med, user_id=user.id if user else None, lat=lat, lng=lng,
                                    sort="price" if r.intent == "price_compare" else "relevance", limit=3)
        if not res.results:
            hint = f" Did you mean “{res.did_you_mean}”?" if res.did_you_mean else ""
            r.reply = f"I couldn't find “{med}” in the MediNet catalogue.{hint}"
            if res.did_you_mean:
                r.suggestions = [f"find {res.did_you_mean}"]
            return
        top = res.results[0]
        name = f"{top.medicine.brand_name} {top.medicine.strength}".strip()
        if top.pharmacies_in_stock:
            best = min(top.offers, key=lambda o: o.price)
            near = next((o for o in top.offers if o.distance_km is not None), None)
            parts = [f"{name} is in stock at {top.pharmacies_in_stock} verified pharmac{'y' if top.pharmacies_in_stock == 1 else 'ies'}.",
                     f"Lowest price: Rs {best.price:,.0f} at {best.pharmacy.name}."]
            if near:
                parts.append(f"Nearest: {near.pharmacy.name} ({near.distance_km:.1f} km).")
            if top.medicine.requires_prescription:
                parts.append("A valid prescription is required at pickup.")
            r.reply = " ".join(parts)
        else:
            r.reply = f"{name} is in the catalogue but currently out of stock at verified pharmacies. Check alternatives on the medicine page."
        for res_item in res.results[:3]:
            m = res_item.medicine
            r.cards.append({"type": "medicine", "id": m.id, "title": f"{m.brand_name} {m.strength}".strip(), "subtitle": f"{m.generic_name} · {m.dosage_form}",
                            "price": res_item.min_price, "in_stock": res_item.pharmacies_in_stock, "href": f"/customer/medicines/{m.id}"})
        r.links = [{"label": f"See all results for {med}", "href": f"/customer/search/results?q={med}"}]
        return

    if r.intent == "find_pharmacy":
        stmt = select(Pharmacy).where(live_pharmacy(), Pharmacy.deleted_at.is_(None))
        low = text.lower()
        if "deliver" in low:
            stmt = stmt.where(Pharmacy.offers_delivery.is_(True))
        if "24" in low or "open now" in low or "night" in low:
            stmt = stmt.where(Pharmacy.is_24_hours.is_(True))
        if city and lat is None:
            stmt = stmt.where(Pharmacy.city.ilike(city))
        rows = db.scalars(stmt.limit(500)).all()
        items = []
        for p in rows:
            d = search_service.haversine_km(lat, lng, p.latitude, p.longitude) if lat is not None and lng is not None else None
            items.append((d if d is not None else 1e9, p))
        items.sort(key=lambda x: (x[0], x[1].name))
        if not items:
            r.reply = "I couldn't find a matching verified pharmacy yet. Try the map and widen the search radius."
            return
        if lat is not None:
            d0, p0 = items[0]
            r.reply = f"The nearest verified pharmacy is {p0.name}, {d0:.1f} km away in {p0.city}. Here are the closest ones:"
        else:
            r.reply = "Here are some verified pharmacies. Share your location (button above) to sort them by distance."
        for d, p in items[:3]:
            po = PharmacyOut.model_validate(p)
            r.cards.append({"type": "pharmacy", "id": p.id, "title": p.name, "subtitle": f"{p.address_line}, {p.city}",
                            "distance_km": round(d, 1) if d < 1e9 else None, "is_24_hours": p.is_24_hours,
                            "offers_delivery": p.offers_delivery, "lat": p.latitude, "lng": p.longitude, "href": f"/customer/pharmacies/{po.id}"})
        return

    if r.intent == "my_reservations" and user is not None and user.role_name == RoleName.CUSTOMER:
        rows = db.scalars(select(Reservation).where(Reservation.customer_id == user.id).order_by(Reservation.id.desc()).limit(3)).all()
        if not rows:
            r.reply = "You don't have any reservations yet. Search a medicine to make your first one."
            r.suggestions = ["Search for a medicine"]
            return
        r.reply = f"Your latest reservation {rows[0].code} is {rows[0].status.replace('_', ' ')}."
        for x in rows:
            r.cards.append({"type": "reservation", "id": x.id, "title": x.code, "subtitle": x.status.replace("_", " "),
                            "price": float(x.total_amount), "href": f"/customer/reservations/{x.id}"})


@router.post("/chat", response_model=ChatOut)
def chat(data: ChatIn, user: User | None = Depends(get_optional_user), db: Session = Depends(get_db)):
    key = f"rl:chat:{user.id if user else 'anon'}"
    if rate_limit.is_limited(key, 40, 60):
        raise HTTPException(429, "You're sending messages too quickly — please wait a few seconds.")
    try:
        r = get_assistant().respond(data.message, user.role_name if user else None)
    except Exception:
        log.exception("Assistant failed")
        return ChatOut(reply="Sorry, I couldn't process that. Try typing a medicine name, or ask for pharmacies near you.",
                       intent="error", suggestions=["Search for a medicine", "Pharmacies near me"], links=[], source="rules")
    try:
        _enrich(db, r, data.message, user, data.lat, data.lng)
    except Exception:
        db.rollback()
        log.warning("Could not attach live data to assistant reply", exc_info=True)
    source = "rules"
    # Safety-critical intents always use the vetted rule text; data replies keep exact numbers.
    if r.intent not in ("emergency", "medical_advice") and not r.cards:
        better = _llm_rephrase(data.message, r.reply)
        if better:
            r.reply, source = better, "llm"
    return ChatOut(reply=r.reply, intent=r.intent, suggestions=r.suggestions, links=r.links, cards=r.cards, source=source)


@router.get("/models")
def models(_: User = Network, db: Session = Depends(get_db)):
    rows = db.scalars(select(MLModelMetadata).order_by(MLModelMetadata.trained_at.desc()).limit(20)).all()
    return [{"id": m.id, "model_name": m.model_name, "version": m.version, "algorithm": m.algorithm, "trained_at": m.trained_at,
             "training_rows": m.training_rows, "metrics": m.metrics, "is_active": m.is_active, "status": m.status, "notes": m.notes} for m in rows]


@router.post("/models/demand/train")
def train_demand(user: User = Admin, db: Session = Depends(get_db)):
    meta = ml_service.train_demand(db)
    audit(db, user.id, "ml.train", "ml_model", meta.id, {"status": meta.status})
    db.commit()
    return {"status": meta.status, "version": meta.version, "metrics": meta.metrics, "notes": meta.notes}


@router.get("/predictions")
def predictions(_: User = Network, db: Session = Depends(get_db), medicine_id: int | None = None, city: str | None = None):
    active = db.scalar(select(MLModelMetadata).where(MLModelMetadata.model_name == "demand_forecast", MLModelMetadata.is_active.is_(True)))
    latest = db.scalar(select(MLModelMetadata).where(MLModelMetadata.model_name == "demand_forecast").order_by(MLModelMetadata.trained_at.desc()))
    if active is None:
        return {"status": latest.status if latest else "not_trained", "message": latest.notes if latest else "No model trained yet.", "series": []}
    stmt = select(DemandPrediction).where(DemandPrediction.model_version == active.version)
    if medicine_id:
        stmt = stmt.where(DemandPrediction.medicine_id == medicine_id)
    if city:
        stmt = stmt.where(DemandPrediction.city == city)
    preds = db.scalars(stmt.order_by(DemandPrediction.medicine_id, DemandPrediction.target_date)).all()
    names = {m.id: f"{m.brand_name} {m.strength}" for m in db.scalars(select(Medicine).where(Medicine.id.in_({p.medicine_id for p in preds} or {-1}))).unique().all()}
    series: dict = {}
    for p in preds:
        s = series.setdefault((p.medicine_id, p.city), {"medicine_id": p.medicine_id, "name": names.get(p.medicine_id), "city": p.city, "points": []})
        s["points"].append({"date": p.target_date.isoformat(), "predicted": p.predicted_demand, "lower": p.lower_bound, "upper": p.upper_bound})
    return {"status": "trained", "version": active.version, "metrics": active.metrics, "trained_at": active.trained_at, "series": list(series.values())}


@router.get("/anomalies", response_model=list[AnomalyOut])
def anomalies(_: User = Admin, db: Session = Depends(get_db), review_status: str | None = Query("open", pattern="^(open|dismissed|confirmed)$")):
    stmt = select(AnomalyFlag)
    if review_status:
        stmt = stmt.where(AnomalyFlag.review_status == review_status)
    return db.scalars(stmt.order_by(AnomalyFlag.score.desc()).limit(200)).all()


@router.post("/anomalies/scan")
def scan(user: User = Admin, db: Session = Depends(get_db)):
    n = ml_service.scan_anomalies(db)
    audit(db, user.id, "ml.anomaly_scan", "anomaly", None, {"new_flags": n})
    db.commit()
    return {"new_flags": n}


@router.post("/anomalies/{flag_id}/review", response_model=AnomalyOut)
def review(flag_id: int, data: AnomalyReview, user: User = Admin, db: Session = Depends(get_db)):
    f = db.get(AnomalyFlag, flag_id)
    if f is None:
        raise HTTPException(404, "Not found")
    f.review_status, f.review_note, f.reviewed_by_id = data.review_status, data.review_note, user.id
    audit(db, user.id, "anomaly.review", "anomaly", f.id, data.model_dump())
    db.commit()
    return f


@router.get("/anomalies/pharmacy-names")
def pharmacy_names(_: User = Admin, db: Session = Depends(get_db)):
    return {p.id: p.name for p in db.scalars(select(Pharmacy)).all()}
